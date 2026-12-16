import { CURATED_GENRES, CURATED_MOVIES, type CatalogEntry } from './cinema-catalog';
import type {
  CastMember,
  Episode,
  Genre,
  MediaType,
  Movie,
  MovieCollection,
  MovieSummary,
  Network,
  NetworkShowcaseRow,
  PosterTheme,
  ProductionCompany,
  RegionCode,
  SeasonSummary,
  SortOption,
  StreamingPagePayload,
  Studio,
  TvSeason,
  VideoAsset,
  WatchAvailability,
  WatchProvider,
} from './types';

const ALLOWED_REGIONS = new Set<RegionCode>(['ALL', 'US', 'GB', 'CA', 'JP', 'DE']);
const TMDB_API_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

export function normalizeRegion(input?: string | null): RegionCode {
  const upper = (input ?? 'ALL').toUpperCase() as RegionCode;
  return ALLOWED_REGIONS.has(upper) ? upper : 'ALL';
}

function getTmdbAuth(): { header?: string; queryParam?: string } | null {
  const raw = process.env.TMDB_API_KEY?.trim();
  if (!raw || raw === 'MY_TMDB_API_KEY') return null;
  if (raw.length > 40) {
    return { header: `Bearer ${raw}` };
  }
  return { queryParam: raw };
}

const TMDB_CACHE_TTL_MS = 15 * 60 * 1000;
const TMDB_STALE_TTL_MS = 60 * 60 * 1000;
const TMDB_CACHE_MAX_ENTRIES = 400;
const HOME_CACHE_MAX_ENTRIES = 32;
const CATALOG_CACHE_MAX_ENTRIES = 200;
const TMDB_BUCKET_CAPACITY = 20;
const TMDB_REFILL_PER_MS = 20 / 1000;

interface TmdbCacheEntry {
  expiresAt: number;
  staleUntil: number;
  data: unknown;
}

interface TmdbGlobalState {
  tmdbResponseCache: Map<string, TmdbCacheEntry>;
  inflightTmdbRequests: Map<string, Promise<unknown>>;
  homePageCache: Map<string, { expiresAt: number; payload: StreamingPagePayload }>;
  catalogQueryCache: Map<string, { expiresAt: number; payload: StreamingPagePayload }>;
  tokens: number;
  lastRefillAt: number;
  cooldownUntil: number;
  limiterChain: Promise<void>;
}

const globalForTmdb = globalThis as typeof globalThis & {
  __kflowTmdbState?: TmdbGlobalState;
};

const tmdbState: TmdbGlobalState =
  globalForTmdb.__kflowTmdbState ??
  (globalForTmdb.__kflowTmdbState = {
    tmdbResponseCache: new Map<string, TmdbCacheEntry>(),
    inflightTmdbRequests: new Map<string, Promise<unknown>>(),
    homePageCache: new Map<string, { expiresAt: number; payload: StreamingPagePayload }>(),
    catalogQueryCache: new Map<string, { expiresAt: number; payload: StreamingPagePayload }>(),
    tokens: TMDB_BUCKET_CAPACITY,
    lastRefillAt: Date.now(),
    cooldownUntil: 0,
    limiterChain: Promise.resolve(),
  });

const {
  tmdbResponseCache,
  inflightTmdbRequests,
  homePageCache,
  catalogQueryCache,
} = tmdbState;

function setBoundedCache<V extends { expiresAt: number; staleUntil?: number }>(
  cache: Map<string, V>,
  key: string,
  value: V,
  maxEntries: number
): void {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= maxEntries) {
    const now = Date.now();
    for (const [k, entry] of cache.entries()) {
      const deadline = entry.staleUntil ?? entry.expiresAt;
      if (deadline <= now) {
        cache.delete(k);
      }
      if (cache.size < maxEntries) break;
    }
    while (cache.size >= maxEntries) {
      const oldestKey = cache.keys().next().value;
      if (!oldestKey) break;
      cache.delete(oldestKey);
    }
  }
  cache.set(key, value);
}

function getFreshCachedEntry<V extends { expiresAt: number }>(
  cache: Map<string, V>,
  key: string
): V | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    return null;
  }
  cache.delete(key);
  cache.set(key, entry);
  return entry;
}

async function acquireTmdbRateSlot(maxWaitMs = 3500): Promise<boolean> {
  const deadline = Date.now() + maxWaitMs;
  const turn = tmdbState.limiterChain.then(async () => {
    while (true) {
      const now = Date.now();
      if (now < tmdbState.cooldownUntil) {
        const waitForCooldown = tmdbState.cooldownUntil - now;
        if (now + waitForCooldown > deadline) {
          return false;
        }
        await new Promise((resolve) => setTimeout(resolve, Math.min(waitForCooldown, 500)));
        continue;
      }

      const elapsed = Math.max(0, now - tmdbState.lastRefillAt);
      if (elapsed > 0) {
        tmdbState.tokens = Math.min(
          TMDB_BUCKET_CAPACITY,
          tmdbState.tokens + elapsed * TMDB_REFILL_PER_MS
        );
        tmdbState.lastRefillAt = now;
      }

      if (tmdbState.tokens >= 1) {
        tmdbState.tokens -= 1;
        return true;
      }

      const neededMs = Math.ceil((1 - tmdbState.tokens) / TMDB_REFILL_PER_MS);
      if (now + neededMs > deadline) {
        return false;
      }
      await new Promise((resolve) =>
        setTimeout(resolve, Math.max(10, Math.min(neededMs, 250)))
      );
    }
  });

  tmdbState.limiterChain = turn.then(
    () => undefined,
    () => undefined
  );
  return turn;
}

function parseRetryAfterMs(headerValue: string | null): number {
  if (!headerValue) return 2000;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(10000, Math.max(1000, Math.ceil(seconds * 1000)));
  }
  return 2000;
}

interface SubrequestBudget {
  used: number;
  limit: number;
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  const runners = Array.from(
    { length: Math.min(Math.max(1, limit), items.length) },
    async () => {
      while (nextIndex < items.length) {
        const current = nextIndex;
        nextIndex += 1;
        results[current] = await worker(items[current], current);
      }
    }
  );

  await Promise.all(runners);
  return results;
}

async function tmdbFetch<T>(
  path: string,
  params: Record<string, string> = {},
  budget?: SubrequestBudget
): Promise<T | null> {
  const auth = getTmdbAuth();
  if (!auth) return null;

  const url = new URL(`${TMDB_API_BASE}${path}`);
  const sortedEntries = Object.entries(params).sort(([a], [b]) => a.localeCompare(b));
  for (const [k, v] of sortedEntries) {
    url.searchParams.set(k, v);
  }
  const cacheKey = url.pathname + url.search;
  const now = Date.now();
  const cached = tmdbResponseCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    tmdbResponseCache.delete(cacheKey);
    tmdbResponseCache.set(cacheKey, cached);
    return cached.data as T;
  }

  const staleData =
    cached && cached.staleUntil > now ? (cached.data as T) : null;

  const inflight = inflightTmdbRequests.get(cacheKey);
  if (inflight) {
    return (await inflight) as T | null;
  }

  if (budget) {
    if (budget.used >= budget.limit) {
      return staleData;
    }
    budget.used += 1;
  }

  if (auth.queryParam) {
    url.searchParams.set('api_key', auth.queryParam);
  }

  const requestPromise = (async () => {
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const permitted = await acquireTmdbRateSlot(3500);
        if (!permitted) {
          return staleData;
        }

        const res = await fetch(url.toString(), {
          headers: {
            Accept: 'application/json',
            ...(auth.header ? { Authorization: auth.header } : {}),
          },
          signal: AbortSignal.timeout(6000),
          cache: 'no-store',
        });

        if (res.status === 429) {
          const retryMs = parseRetryAfterMs(res.headers.get('retry-after'));
          tmdbState.cooldownUntil = Math.max(
            tmdbState.cooldownUntil,
            Date.now() + retryMs
          );
          tmdbState.tokens = 0;
          if (attempt === 0 && retryMs <= 2500) {
            continue;
          }
          return staleData;
        }

        if (!res.ok) return staleData;
        const json = (await res.json()) as T;
        const resolvedAt = Date.now();
        setBoundedCache(
          tmdbResponseCache,
          cacheKey,
          {
            expiresAt: resolvedAt + TMDB_CACHE_TTL_MS,
            staleUntil: resolvedAt + TMDB_STALE_TTL_MS,
            data: json,
          },
          TMDB_CACHE_MAX_ENTRIES
        );
        return json;
      }
      return staleData;
    } catch {
      return staleData;
    } finally {
      inflightTmdbRequests.delete(cacheKey);
    }
  })();

  inflightTmdbRequests.set(cacheKey, requestPromise);
  return (await requestPromise) as T | null;
}

interface TmdbProviderRaw {
  provider_id: number;
  provider_name: string;
}

interface TmdbWatchLocaleRaw {
  link?: string;
  flatrate?: TmdbProviderRaw[];
  rent?: TmdbProviderRaw[];
  buy?: TmdbProviderRaw[];
}

interface TmdbMediaRaw {
  id: number;
  media_type?: 'movie' | 'tv' | 'person';
  known_for?: TmdbMediaRaw[];
  title?: string;
  name?: string;
  tagline?: string;
  overview?: string;
  release_date?: string;
  first_air_date?: string;
  runtime?: number;
  episode_run_time?: number[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  original_language?: string;
  budget?: number;
  belongs_to_collection?: { id: number; name: string } | null;
  production_companies?: { id: number; name: string; logo_path?: string | null }[];
  networks?: { id: number; name: string; logo_path?: string | null }[];
  poster_path?: string | null;
  backdrop_path?: string | null;
  genre_ids?: number[];
  genres?: { id: number; name: string }[];
  created_by?: { id: number; name: string }[];
  credits?: {
    cast?: {
      id: number;
      name: string;
      character: string;
      known_for_department?: string;
      profile_path?: string | null;
    }[];
    crew?: { id: number; name: string; job: string }[];
  };
  videos?: {
    results?: {
      id: string;
      name: string;
      key: string;
      site: string;
      type: string;
      official?: boolean;
      published_at?: string;
    }[];
  };
  'watch/providers'?: {
    results?: Record<string, TmdbWatchLocaleRaw>;
  };
  recommendations?: {
    results?: TmdbMediaRaw[];
  };
  similar?: {
    results?: TmdbMediaRaw[];
  };
  images?: {
    posters?: {
      file_path: string;
      iso_639_1: string | null;
      width: number;
      height: number;
      vote_average: number;
    }[];
    logos?: {
      file_path: string;
      iso_639_1: string | null;
      width: number;
      height: number;
      vote_average: number;
    }[];
  };
  seasons?: TmdbSeasonSummaryRaw[];
  'season/1'?: TmdbSeasonDetailRaw;
}

interface TmdbSeasonSummaryRaw {
  id: number;
  season_number: number;
  name?: string;
  episode_count?: number;
  air_date?: string | null;
  overview?: string;
}

interface TmdbEpisodeRaw {
  id: number;
  episode_number: number;
  season_number: number;
  name?: string;
  overview?: string;
  air_date?: string | null;
  runtime?: number | null;
  still_path?: string | null;
  vote_average?: number;
}

interface TmdbSeasonDetailRaw {
  id: number;
  season_number: number;
  name?: string;
  overview?: string;
  air_date?: string | null;
  episodes?: TmdbEpisodeRaw[];
}

const FALLBACK_THEMES: PosterTheme[] = [
  { bgFrom: '#0A111A', bgTo: '#1B2838', accent: '#E5A93C', ink: '#F4F4F5', motif: 'eclipse' },
  { bgFrom: '#190D10', bgTo: '#2E161B', accent: '#E11D48', ink: '#FAF5F5', motif: 'spiral' },
  { bgFrom: '#0E171D', bgTo: '#23343F', accent: '#7FA6B8', ink: '#F1F5F9', motif: 'wave' },
  { bgFrom: '#1E130B', bgTo: '#3A2312', accent: '#F59E0B', ink: '#FEF3C7', motif: 'monolith' },
];

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function mapTmdbProviders(
  list: TmdbProviderRaw[] | undefined,
  tier: WatchProvider['tier'],
  limit = 6
): WatchProvider[] {
  if (!list) return [];
  return list.slice(0, limit).map((p) => ({
    providerId: p.provider_id,
    providerName: p.provider_name,
    tier,
    shortCode: p.provider_name
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 4)
      .toUpperCase(),
  }));
}

function dedupeProviders(list: WatchProvider[], limit = 8): WatchProvider[] {
  const seen = new Set<string>();
  const out: WatchProvider[] = [];
  for (const p of list) {
    const key = p.providerName.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(p);
    }
    if (out.length >= limit) break;
  }
  return out;
}

function buildGlobalTmdbWatchAvailability(
  tmdbId: number,
  mediaType: MediaType,
  results: Record<string, TmdbWatchLocaleRaw> | undefined,
  region: RegionCode
): WatchAvailability {
  const tmdbSegment = mediaType === 'SERIES' ? 'tv' : 'movie';
  if (!results) {
    return {
      region,
      link: `https://www.themoviedb.org/${tmdbSegment}/${tmdbId}/watch`,
      flatrate: [],
      rent: [],
      buy: [],
    };
  }

  if (region !== 'ALL' && results[region]) {
    const wp = results[region];
    return {
      region,
      link: wp.link ?? `https://www.themoviedb.org/${tmdbSegment}/${tmdbId}/watch?locale=${region}`,
      flatrate: mapTmdbProviders(wp.flatrate, 'FLATRATE'),
      rent: mapTmdbProviders(wp.rent, 'RENT'),
      buy: mapTmdbProviders(wp.buy, 'BUY'),
    };
  }

  // Merge watch providers across major streaming locales for global "ALL" availability
  const priorityLocales = ['US', 'GB', 'CA', 'AU', 'DE', 'JP', 'FR'];
  const allLocales = [
    ...priorityLocales.filter((loc) => Boolean(results[loc])),
    ...Object.keys(results).filter((loc) => !priorityLocales.includes(loc)),
  ];

  const flatrate: WatchProvider[] = [];
  const rent: WatchProvider[] = [];
  const buy: WatchProvider[] = [];

  for (const loc of allLocales.slice(0, 8)) {
    const entry = results[loc];
    if (!entry) continue;
    flatrate.push(...mapTmdbProviders(entry.flatrate, 'FLATRATE', 6));
    rent.push(...mapTmdbProviders(entry.rent, 'RENT', 6));
    buy.push(...mapTmdbProviders(entry.buy, 'BUY', 6));
  }

  return {
    region: 'ALL',
    link: results.US?.link ?? `https://www.themoviedb.org/${tmdbSegment}/${tmdbId}/watch`,
    flatrate: dedupeProviders(flatrate, 8),
    rent: dedupeProviders(rent, 6),
    buy: dedupeProviders(buy, 6),
  };
}

type TmdbLogoRaw = NonNullable<NonNullable<TmdbMediaRaw['images']>['logos']>[number];

function pickBestLogoUrl(rawLogos?: TmdbLogoRaw[]): string | null {
  const logos = (rawLogos ?? []).filter(
    (l) => !l.file_path.toLowerCase().endsWith('.svg')
  );
  const englishLogos = logos.filter((l) => l.iso_639_1 === 'en');
  const pool = englishLogos.length > 0 ? englishLogos : logos;
  const bestLogo = [...pool].sort((a, b) => {
    const aAspect = a.width / Math.max(a.height, 1);
    const bAspect = b.width / Math.max(b.height, 1);
    const aWide = aAspect >= 1.2 ? 1 : 0;
    const bWide = bAspect >= 1.2 ? 1 : 0;
    if (aWide !== bWide) return bWide - aWide;
    return b.vote_average - a.vote_average;
  })[0];

  return bestLogo ? `${TMDB_IMAGE_BASE}/w500${bestLogo.file_path}` : null;
}

const TMDB_GENRE_BY_ID = new Map<number, Genre>([
  [28, { id: 28, name: 'Action', slug: 'action' }],
  [12, { id: 12, name: 'Adventure', slug: 'adventure' }],
  [16, { id: 16, name: 'Animation', slug: 'animation' }],
  [35, { id: 35, name: 'Comedy', slug: 'comedy' }],
  [80, { id: 80, name: 'Crime', slug: 'crime' }],
  [99, { id: 99, name: 'Documentary', slug: 'documentary' }],
  [18, { id: 18, name: 'Drama', slug: 'drama' }],
  [10751, { id: 10751, name: 'Family', slug: 'family' }],
  [14, { id: 14, name: 'Fantasy', slug: 'fantasy' }],
  [36, { id: 36, name: 'History', slug: 'history' }],
  [27, { id: 27, name: 'Horror', slug: 'horror' }],
  [10402, { id: 10402, name: 'Music', slug: 'music' }],
  [9648, { id: 9648, name: 'Mystery', slug: 'mystery' }],
  [10749, { id: 10749, name: 'Romance', slug: 'romance' }],
  [878, { id: 878, name: 'Sci-Fi', slug: 'sci-fi' }],
  [53, { id: 53, name: 'Thriller', slug: 'thriller' }],
  [10752, { id: 10752, name: 'War', slug: 'war' }],
  [37, { id: 37, name: 'Western', slug: 'western' }],
  [10759, { id: 10759, name: 'Action & Adventure', slug: 'action' }],
  [10765, { id: 10765, name: 'Sci-Fi & Fantasy', slug: 'sci-fi' }],
]);

function mapTmdbMedia(
  raw: TmdbMediaRaw,
  mediaType: MediaType,
  region: RegionCode,
  index = 0
): Movie {
  const dateStr =
    mediaType === 'SERIES'
      ? raw.first_air_date || raw.release_date || '2026-01-01'
      : raw.release_date || raw.first_air_date || '2026-01-01';
  const year = Number.parseInt(dateStr.slice(0, 4), 10) || 2026;
  const title = (mediaType === 'SERIES' ? raw.name || raw.title : raw.title || raw.name) || 'Untitled';

  const genres: Genre[] =
    raw.genres?.map((g) => ({ id: g.id, name: g.name, slug: slugify(g.name) })) ??
    (raw.genre_ids ?? [])
      .map((gid) => TMDB_GENRE_BY_ID.get(gid) ?? CURATED_GENRES.find((cg) => cg.id === gid))
      .filter((g): g is Genre => Boolean(g));

  const director =
    mediaType === 'SERIES'
      ? raw.created_by?.[0]?.name ||
        raw.credits?.crew?.find((c) => c.job === 'Director' || c.job === 'Executive Producer')
          ?.name ||
        'Showrunner'
      : raw.credits?.crew?.find((c) => c.job === 'Director')?.name ?? 'Featured Director';

  const cinematographer =
    raw.credits?.crew?.find((c) => c.job === 'Director of Photography')?.name ??
    'Unit Photography';

  const cast: CastMember[] = (raw.credits?.cast ?? []).slice(0, 16).map((c) => ({
    id: c.id,
    name: c.name,
    character: c.character || 'Cast',
    department: c.known_for_department || 'Acting',
    profileUrl: c.profile_path ? `${TMDB_IMAGE_BASE}/w185${c.profile_path}` : null,
  }));

  const watchAvailability = buildGlobalTmdbWatchAvailability(
    raw.id,
    mediaType,
    raw['watch/providers']?.results,
    region
  );

  const seenVideoKeys = new Set<string>();
  const videos: VideoAsset[] = (raw.videos?.results ?? [])
    .filter((v) => {
      if (v.site !== 'YouTube' || !v.key || v.type !== 'Trailer') return false;
      if (seenVideoKeys.has(v.key)) return false;
      seenVideoKeys.add(v.key);
      return true;
    })
    .sort((a, b) => {
      const officialDiff = (b.official ? 1 : 0) - (a.official ? 1 : 0);
      if (officialDiff !== 0) return officialDiff;
      return (b.published_at ?? '').localeCompare(a.published_at ?? '');
    })
    .slice(0, 24)
    .map((v) => ({
      id: v.id,
      name: v.name,
      key: v.key,
      site: v.site,
      type: 'Trailer',
    }));

  const recommendedRaw = raw.recommendations?.results ?? [];
  const similarFallbackRaw = raw.similar?.results ?? [];
  const relatedPool: TmdbMediaRaw[] = [];
  const seenRelatedIds = new Set<number>();

  for (const item of [...recommendedRaw, ...similarFallbackRaw]) {
    if (item.id === raw.id || seenRelatedIds.has(item.id)) continue;
    seenRelatedIds.add(item.id);
    relatedPool.push(item);
    if (relatedPool.length >= 16) break;
  }

  const similar: MovieSummary[] = relatedPool.map((sim, idx) => {
    const simMediaType: MediaType =
      sim.media_type === 'tv' ? 'SERIES' : sim.media_type === 'movie' ? 'MOVIE' : mediaType;
    const simDate = sim.first_air_date || sim.release_date || '2025-01-01';
    return {
      id: simMediaType === 'SERIES' ? `tmdb-tv-${sim.id}` : `tmdb-${sim.id}`,
      tmdbId: sim.id,
      mediaType: simMediaType,
      seasonsCount: sim.number_of_seasons ?? null,
      title:
        (simMediaType === 'SERIES' ? sim.name || sim.title : sim.title || sim.name) || 'Untitled',
      releaseDate: simDate,
      releaseYear: Number.parseInt(simDate.slice(0, 4), 10) || 2025,
      runtimeMinutes: sim.runtime ?? sim.episode_run_time?.[0] ?? 50,
      voteAverage: Number((sim.vote_average ?? 7.5).toFixed(1)),
      director: 'TMDB Catalog',
      posterUrl: sim.poster_path ? `${TMDB_IMAGE_BASE}/w500${sim.poster_path}` : null,
      posterTheme: FALLBACK_THEMES[idx % FALLBACK_THEMES.length],
      genres: [],
      primaryProviders: [],
    };
  });

  const logoUrl = pickBestLogoUrl(raw.images?.logos);

  const posters = (raw.images?.posters ?? []).filter(
    (p) => !p.file_path.toLowerCase().endsWith('.svg')
  );
  const textlessPosters = posters.filter(
    (p) => p.iso_639_1 === null || p.iso_639_1 === 'xx'
  );
  const bestTextlessPoster = [...textlessPosters].sort((a, b) => {
    const aPortrait = a.height >= a.width ? 1 : 0;
    const bPortrait = b.height >= b.width ? 1 : 0;
    if (aPortrait !== bPortrait) return bPortrait - aPortrait;
    return b.vote_average - a.vote_average;
  })[0];
  const cleanPosterUrl = bestTextlessPoster
    ? `${TMDB_IMAGE_BASE}/w500${bestTextlessPoster.file_path}`
    : null;

  const rawSeasons = (raw.seasons ?? [])
    .filter((s) => (s.episode_count ?? 0) > 0)
    .map<SeasonSummary>((s) => ({
      id: s.id ?? raw.id * 100 + s.season_number,
      seasonNumber: s.season_number,
      name: s.name || `Season ${s.season_number}`,
      episodeCount: s.episode_count ?? 0,
      airDate: s.air_date ?? null,
      overview: s.overview || '',
    }));
  const regularSeasons = rawSeasons.filter((s) => s.seasonNumber >= 1);
  const seasons =
    mediaType === 'SERIES'
      ? regularSeasons.length > 0
        ? regularSeasons
        : rawSeasons
      : null;

  const mapTmdbSeasonDetail = (seasonRaw?: TmdbSeasonDetailRaw | null): TvSeason | null => {
    if (!seasonRaw) return null;
    const seasonNum = seasonRaw.season_number ?? 1;
    const episodes: Episode[] = (seasonRaw.episodes ?? []).map((ep) => ({
      id: ep.id ?? raw.id * 10000 + seasonNum * 100 + ep.episode_number,
      episodeNumber: ep.episode_number,
      seasonNumber: ep.season_number ?? seasonNum,
      name: ep.name || `Episode ${ep.episode_number}`,
      overview: ep.overview || '',
      airDate: ep.air_date ?? null,
      runtimeMinutes: ep.runtime ?? raw.episode_run_time?.[0] ?? null,
      stillUrl: ep.still_path ? `${TMDB_IMAGE_BASE}/w500${ep.still_path}` : null,
      voteAverage: Number((ep.vote_average ?? 0).toFixed(1)),
    }));
    return {
      id: seasonRaw.id ?? raw.id * 100 + seasonNum,
      seasonNumber: seasonNum,
      name: seasonRaw.name || `Season ${seasonNum}`,
      overview: seasonRaw.overview || '',
      airDate: seasonRaw.air_date ?? null,
      episodes,
    };
  };

  const initialSeason =
    mediaType === 'SERIES' ? mapTmdbSeasonDetail(raw['season/1']) : null;

  const companyPool = [
    ...(raw.production_companies ?? []),
    ...(mediaType === 'SERIES' ? raw.networks ?? [] : []),
  ];
  const seenCompanyIds = new Set<number>();
  const uniqueCompanies = companyPool.filter((c) => {
    if (seenCompanyIds.has(c.id)) return false;
    seenCompanyIds.add(c.id);
    return true;
  });
  const sortedCompanies = [
    ...uniqueCompanies.filter((c) => Boolean(c.logo_path)),
    ...uniqueCompanies.filter((c) => !c.logo_path),
  ];
  const productionCompanies: ProductionCompany[] = sortedCompanies.slice(0, 2).map((c) => ({
    id: c.id,
    name: c.name,
    logoUrl: c.logo_path ? `${TMDB_IMAGE_BASE}/w500${c.logo_path}` : null,
  }));

  return {
    id: mediaType === 'SERIES' ? `tmdb-tv-${raw.id}` : `tmdb-${raw.id}`,
    tmdbId: raw.id,
    mediaType,
    seasonsCount: mediaType === 'SERIES' ? raw.number_of_seasons ?? 1 : null,
    episodesCount: mediaType === 'SERIES' ? raw.number_of_episodes ?? 10 : null,
    seasons,
    initialSeason,
    title,
    tagline: raw.tagline || '',
    overview: raw.overview || 'Synopsis unavailable.',
    releaseDate: dateStr,
    releaseYear: year,
    runtimeMinutes:
      mediaType === 'SERIES'
        ? raw.episode_run_time?.[0] || raw.runtime || 48
        : raw.runtime || 120,
    voteAverage: Number((raw.vote_average ?? 7.8).toFixed(1)),
    voteCount: raw.vote_count ?? 0,
    popularity: Number((raw.popularity ?? 50).toFixed(1)),
    certification: mediaType === 'SERIES' ? 'TV-MA' : 'PG-13',
    director,
    cinematographer,
    language: (raw.original_language || 'en').toUpperCase(),
    quality: '4K HDR10',
    budget: mediaType === 'MOVIE' && raw.budget && raw.budget > 0 ? raw.budget : null,
    collectionId: raw.belongs_to_collection?.id ?? null,
    collectionName: raw.belongs_to_collection?.name ?? null,
    productionCompanies,
    posterUrl: raw.poster_path ? `${TMDB_IMAGE_BASE}/w500${raw.poster_path}` : null,
    cleanPosterUrl,
    backdropUrl: raw.backdrop_path ? `${TMDB_IMAGE_BASE}/w1280${raw.backdrop_path}` : null,
    logoUrl,
    posterTheme: FALLBACK_THEMES[index % FALLBACK_THEMES.length],
    genres: genres.length > 0 ? genres : [CURATED_GENRES[1]],
    cast,
    watchAvailability,
    videos,
    similar,
  };
}

function getCuratedGlobalWatch(entry: CatalogEntry, region: RegionCode): WatchAvailability {
  if (region !== 'ALL') {
    return entry.regionalWatch[region] ?? entry.regionalWatch.US;
  }

  const allFlatrate: WatchProvider[] = [];
  const allRent: WatchProvider[] = [];
  const allBuy: WatchProvider[] = [];
  for (const r of ['US', 'GB', 'CA', 'JP', 'DE'] as const) {
    const loc = entry.regionalWatch[r];
    if (!loc) continue;
    allFlatrate.push(...loc.flatrate);
    allRent.push(...loc.rent);
    allBuy.push(...loc.buy);
  }
  return {
    region: 'ALL',
    link: entry.regionalWatch.US.link,
    flatrate: dedupeProviders(allFlatrate, 6),
    rent: dedupeProviders(allRent, 4),
    buy: dedupeProviders(allBuy, 4),
  };
}

function buildCuratedSeason(entry: CatalogEntry, seasonNumber: number): TvSeason {
  const totalSeasons = Math.max(1, entry.seasonsCount ?? 1);
  const clampedSeason = Math.min(Math.max(1, seasonNumber), totalSeasons);
  const totalEpisodes = Math.max(6, entry.episodesCount ?? 8);
  const perSeason = Math.max(4, Math.min(10, Math.round(totalEpisodes / totalSeasons)));
  const seasonYear = entry.releaseYear - (totalSeasons - clampedSeason);

  const chapterTitles = [
    'First Signal',
    'The Fault Line',
    'Quiet Orbit',
    'Glass Horizon',
    'Meridian Drift',
    'Nocturne',
    'Low Tide',
    'Second Light',
    'The Reckoning',
    'Final Transmission',
  ];

  const episodes: Episode[] = Array.from({ length: perSeason }, (_, idx) => {
    const epNum = idx + 1;
    const epTitle = chapterTitles[idx % chapterTitles.length];
    const month = String(((idx % 10) + 1)).padStart(2, '0');
    const day = String(((idx * 3) % 24) + 2).padStart(2, '0');
    return {
      id: entry.tmdbId * 100 + clampedSeason * 20 + epNum,
      episodeNumber: epNum,
      seasonNumber: clampedSeason,
      name: epTitle,
      overview:
        idx === 0
          ? entry.overview
          : `Chapter ${epNum} of Season ${clampedSeason} follows ${entry.cast[0]?.name ?? 'the ensemble'} as new disclosures reshape the balance across ${entry.title}.`,
      airDate: `${seasonYear}-${month}-${day}`,
      runtimeMinutes: entry.runtimeMinutes,
      stillUrl: entry.backdropUrl,
      voteAverage: entry.voteAverage,
    };
  });

  return {
    id: entry.tmdbId * 10 + clampedSeason,
    seasonNumber: clampedSeason,
    name: `Season ${clampedSeason}`,
    overview: entry.overview,
    airDate: `${seasonYear}-01-15`,
    episodes,
  };
}

function buildCuratedSeasons(entry: CatalogEntry): SeasonSummary[] | null {
  if (entry.mediaType !== 'SERIES') return null;
  const totalSeasons = Math.max(1, entry.seasonsCount ?? 1);
  const totalEpisodes = Math.max(6, entry.episodesCount ?? 8);
  const perSeason = Math.max(4, Math.min(10, Math.round(totalEpisodes / totalSeasons)));
  return Array.from({ length: totalSeasons }, (_, idx) => {
    const num = idx + 1;
    const year = entry.releaseYear - (totalSeasons - num);
    return {
      id: entry.tmdbId * 10 + num,
      seasonNumber: num,
      name: `Season ${num}`,
      episodeCount: perSeason,
      airDate: `${year}-01-15`,
      overview: entry.overview,
    };
  });
}

function hydrateCuratedMovie(entry: CatalogEntry, region: RegionCode): Movie {
  const mediaType: MediaType = entry.mediaType ?? 'MOVIE';
  const watchAvailability = getCuratedGlobalWatch(entry, region);
  const seasons = buildCuratedSeasons(entry);
  const initialSeason = mediaType === 'SERIES' ? buildCuratedSeason(entry, 1) : null;

  const similar: MovieSummary[] = entry.similarIds
    .map((sid) => CURATED_MOVIES.find((m) => m.id === sid))
    .filter((m): m is CatalogEntry => Boolean(m))
    .map((m) => {
      const mWatch = getCuratedGlobalWatch(m, region);
      return {
        id: m.id,
        tmdbId: m.tmdbId,
        mediaType: m.mediaType ?? 'MOVIE',
        seasonsCount: m.seasonsCount ?? null,
        title: m.title,
        releaseDate: m.releaseDate,
        releaseYear: m.releaseYear,
        runtimeMinutes: m.runtimeMinutes,
        voteAverage: m.voteAverage,
        director: m.director,
        posterUrl: m.posterUrl,
        posterTheme: m.posterTheme,
        genres: m.genres,
        primaryProviders: mWatch.flatrate.map((p) => p.providerName),
      };
    });

  return {
    id: entry.id,
    tmdbId: entry.tmdbId,
    mediaType,
    seasonsCount: entry.seasonsCount ?? null,
    episodesCount: entry.episodesCount ?? null,
    seasons,
    initialSeason,
    title: entry.title,
    tagline: entry.tagline,
    overview: entry.overview,
    releaseDate: entry.releaseDate,
    releaseYear: entry.releaseYear,
    runtimeMinutes: entry.runtimeMinutes,
    voteAverage: entry.voteAverage,
    voteCount: entry.voteCount,
    popularity: entry.popularity,
    certification: entry.certification,
    director: entry.director,
    cinematographer: entry.cinematographer,
    language: entry.language,
    quality: entry.quality,
    budget: null,
    collectionName: null,
    productionCompanies: [],
    posterUrl: entry.posterUrl,
    cleanPosterUrl: entry.cleanPosterUrl ?? entry.posterUrl,
    backdropUrl: entry.backdropUrl,
    logoUrl: entry.logoUrl ?? null,
    posterTheme: entry.posterTheme,
    genres: entry.genres,
    cast: entry.cast,
    watchAvailability,
    videos: entry.videos,
    similar,
  };
}

interface StudioConfig {
  id: number;
  slug: string;
  name: string;
  discoverCompanies: string;
  accentColor: string;
  invertLogo?: boolean;
  fallbackLogoPath: string;
}

const STUDIO_REGISTRY: StudioConfig[] = [
  {
    id: 420,
    slug: 'marvel-studios',
    name: 'Marvel Studios',
    discoverCompanies: '420',
    accentColor: '#E23636',
    invertLogo: false,
    fallbackLogoPath: '/mIkZDuulwMPzESbzF9lg3rD8CcO.png',
  },
  {
    id: 128064,
    slug: 'dc-studios',
    name: 'DC',
    discoverCompanies: '128064|9993|429',
    accentColor: '#0476F2',
    invertLogo: true,
    fallbackLogoPath: '/13F3Jf7EFAcREU0xzZqJnVnyGXu.png',
  },
  {
    id: 3,
    slug: 'pixar',
    name: 'Pixar',
    discoverCompanies: '3',
    accentColor: '#38BDF8',
    invertLogo: true,
    fallbackLogoPath: '/1TjvGVDMYsj6JBxOAkUHpPEwLf7.png',
  },
  {
    id: 174,
    slug: 'warner-bros',
    name: 'Warner Bros.',
    discoverCompanies: '174',
    accentColor: '#F59E0B',
    invertLogo: false,
    fallbackLogoPath: '/zhD3hhtKB5qyv7ZeL4uLpNxgMVU.png',
  },
  {
    id: 2,
    slug: 'walt-disney',
    name: 'Disney',
    discoverCompanies: '2|6125',
    accentColor: '#3B82F6',
    invertLogo: true,
    fallbackLogoPath: '/wdrCwmRnLFJhEoH8GSfymY85KHT.png',
  },
  {
    id: 41077,
    slug: 'a24',
    name: 'A24',
    discoverCompanies: '41077',
    accentColor: '#E4E4E7',
    invertLogo: true,
    fallbackLogoPath: '/1ZXsGaFPgrgS6ZZGS37AqD5uU12.png',
  },
  {
    id: 33,
    slug: 'universal',
    name: 'Universal',
    discoverCompanies: '33',
    accentColor: '#60A5FA',
    invertLogo: true,
    fallbackLogoPath: '/8lvHyhjr8oUKOOy2dKXoALWKdp0.png',
  },
  {
    id: 4,
    slug: 'paramount',
    name: 'Paramount',
    discoverCompanies: '4',
    accentColor: '#0EA5E9',
    invertLogo: true,
    fallbackLogoPath: '/jay6WcMgagAklUt7i9Euwj1pzTF.png',
  },
  {
    id: 1,
    slug: 'lucasfilm',
    name: 'Lucasfilm',
    discoverCompanies: '1',
    accentColor: '#FBBF24',
    invertLogo: true,
    fallbackLogoPath: '/tlVSws0RvvtPBwViUyOFAO0vcQS.png',
  },
  {
    id: 34,
    slug: 'sony-pictures',
    name: 'Sony Pictures',
    discoverCompanies: '34|5',
    accentColor: '#A1A1AA',
    invertLogo: true,
    fallbackLogoPath: '/xAb1o9HrSvKBo9mnXC8fJKDNu00.png',
  },
  {
    id: 521,
    slug: 'dreamworks',
    name: 'DreamWorks',
    discoverCompanies: '521|27',
    accentColor: '#38BDF8',
    invertLogo: true,
    fallbackLogoPath: '/3BPX5VGBov8SDqTV7wC1L1xShAS.png',
  },
  {
    id: 10342,
    slug: 'studio-ghibli',
    name: 'Studio Ghibli',
    discoverCompanies: '10342',
    accentColor: '#2DD4BF',
    invertLogo: true,
    fallbackLogoPath: '/uFuxPEZRUcBTEiYIxjHJq62Vr77.png',
  },
];

async function resolveStudios(): Promise<Studio[]> {
  return STUDIO_REGISTRY.map((s) => ({
    id: s.id,
    slug: s.slug,
    name: s.name,
    logoUrl: `${TMDB_IMAGE_BASE}/w500${s.fallbackLogoPath}`,
    accentColor: s.accentColor,
    invertLogo: s.invertLogo ?? false,
  }));
}

interface NetworkConfig {
  id: number;
  slug: string;
  name: string;
  discoverNetworks: string;
  discoverMovieProviders: string;
  accentColor: string;
  invertLogo?: boolean;
  fallbackLogoPath: string;
}

const NETWORK_REGISTRY: NetworkConfig[] = [
  {
    id: 213,
    slug: 'netflix',
    name: 'Netflix',
    discoverNetworks: '213',
    discoverMovieProviders: '8',
    accentColor: '#E50914',
    invertLogo: false,
    fallbackLogoPath: '/wwemzKWzjKYJFfCeiB57q3r4Bcm.png',
  },
  {
    id: 2552,
    slug: 'apple-tv-plus',
    name: 'Apple TV+',
    discoverNetworks: '2552',
    discoverMovieProviders: '350',
    accentColor: '#F5F5F7',
    invertLogo: true,
    fallbackLogoPath: '/bngHRFi794mnMq34gfVcm9nDxN1.png',
  },
  {
    id: 49,
    slug: 'hbo',
    name: 'HBO',
    discoverNetworks: '49|6783',
    discoverMovieProviders: '1899|384',
    accentColor: '#A855F7',
    invertLogo: true,
    fallbackLogoPath: '/tuomPhY2UtuPTqqFnKMVHvSb724.png',
  },
  {
    id: 2739,
    slug: 'disney-plus',
    name: 'Disney+',
    discoverNetworks: '2739',
    discoverMovieProviders: '337',
    accentColor: '#1D4ED8',
    invertLogo: true,
    fallbackLogoPath: '/1edZOYAfoyZyZ3rklNSiUpXX30Q.png',
  },
  {
    id: 1024,
    slug: 'prime-video',
    name: 'Prime Video',
    discoverNetworks: '1024',
    discoverMovieProviders: '9|119',
    accentColor: '#00A8E1',
    invertLogo: false,
    fallbackLogoPath: '/w7HfLNm9CWwRmAMU58udl2L7We7.png',
  },
  {
    id: 453,
    slug: 'hulu',
    name: 'Hulu',
    discoverNetworks: '453',
    discoverMovieProviders: '15',
    accentColor: '#1CE783',
    invertLogo: false,
    fallbackLogoPath: '/pqUTCleNUiTLAVlelGxUgWn1ELh.png',
  },
  {
    id: 4330,
    slug: 'paramount-plus',
    name: 'Paramount+',
    discoverNetworks: '4330',
    discoverMovieProviders: '531',
    accentColor: '#0064FF',
    invertLogo: false,
    fallbackLogoPath: '/fi83B1oztoS47xxcemFdPMhIzK.png',
  },
  {
    id: 3353,
    slug: 'peacock',
    name: 'Peacock',
    discoverNetworks: '3353',
    discoverMovieProviders: '386|387',
    accentColor: '#FACC15',
    invertLogo: true,
    fallbackLogoPath: '/gIAcGTjKKr0KOHL5s4O36roJ8p7.png',
  },
  {
    id: 88,
    slug: 'fx',
    name: 'FX',
    discoverNetworks: '88',
    discoverMovieProviders: '384|15',
    accentColor: '#E4E4E7',
    invertLogo: true,
    fallbackLogoPath: '/aexGjtcs42DgRtZh7zOxayiry4J.png',
  },
  {
    id: 174,
    slug: 'amc',
    name: 'AMC',
    discoverNetworks: '174',
    discoverMovieProviders: '526|528',
    accentColor: '#F59E0B',
    invertLogo: true,
    fallbackLogoPath: '/pmvRmATOCaDykE6JrVoeYxlFHw3.png',
  },
  {
    id: 67,
    slug: 'showtime',
    name: 'Showtime',
    discoverNetworks: '67',
    discoverMovieProviders: '37|531',
    accentColor: '#EF4444',
    invertLogo: false,
    fallbackLogoPath: '/257LvQnSLHJAWf6rtJjJbxRkJhL.png',
  },
  {
    id: 1112,
    slug: 'crunchyroll',
    name: 'Crunchyroll',
    discoverNetworks: '1112',
    discoverMovieProviders: '283',
    accentColor: '#F47521',
    invertLogo: false,
    fallbackLogoPath: '/qqyXcZlJQKlRmAD1TCKV7mGLQlt.png',
  },
];

async function resolveNetworks(): Promise<Network[]> {
  return NETWORK_REGISTRY.map((n) => ({
    id: n.id,
    slug: n.slug,
    name: n.name,
    logoUrl: `${TMDB_IMAGE_BASE}/w500${n.fallbackLogoPath}`,
    accentColor: n.accentColor,
    invertLogo: n.invertLogo ?? false,
  }));
}

interface ShowcasePoolInput {
  topRatedMovies?: TmdbMediaRaw[];
  trendingMovies?: TmdbMediaRaw[];
  nowPlayingMovies?: TmdbMediaRaw[];
  topRatedTv?: TmdbMediaRaw[];
  trendingTv?: TmdbMediaRaw[];
}

function buildCuratedShowcaseRows(
  region: RegionCode,
  hydratedById: Map<string, Movie>,
  fallbackPool: Movie[],
  pools?: ShowcasePoolInput
): NetworkShowcaseRow[] {
  const combinedMap = new Map<string, Movie>();

  for (const [id, m] of hydratedById.entries()) {
    if (m.posterUrl || m.backdropUrl) combinedMap.set(id, m);
  }

  if (pools) {
    const ingest = (list: TmdbMediaRaw[] | undefined, mediaType: MediaType) => {
      if (!list) return;
      for (let idx = 0; idx < list.length; idx++) {
        const r = list[idx];
        if (!r || !r.poster_path) continue;
        const id = mediaType === 'SERIES' ? `tmdb-tv-${r.id}` : `tmdb-${r.id}`;
        if (combinedMap.has(id)) continue;
        combinedMap.set(id, mapTmdbMedia(r, mediaType, region, idx));
      }
    };

    ingest(pools.topRatedMovies, 'MOVIE');
    ingest(pools.topRatedTv, 'SERIES');
    ingest(pools.trendingMovies, 'MOVIE');
    ingest(pools.trendingTv, 'SERIES');
    ingest(pools.nowPlayingMovies, 'MOVIE');
  }

  for (const m of fallbackPool) {
    if (!combinedMap.has(m.id)) combinedMap.set(m.id, m);
  }

  const allPool = Array.from(combinedMap.values());
  const usedIds = new Set<string>();

  const pickRow = (
    slug: string,
    name: string,
    predicate: (m: Movie) => boolean,
    sortFn?: (a: Movie, b: Movie) => number
  ): NetworkShowcaseRow | null => {
    const primary = allPool.filter((m) => predicate(m) && !usedIds.has(m.id));
    const secondary = allPool.filter((m) => predicate(m) && usedIds.has(m.id));
    if (sortFn) {
      primary.sort(sortFn);
      secondary.sort(sortFn);
    }
    const chosen = [...primary, ...secondary].slice(0, 12);
    if (chosen.length === 0) return null;
    for (const m of chosen) usedIds.add(m.id);
    return { slug, name, movies: chosen };
  };

  const definitions: {
    slug: string;
    name: string;
    predicate: (m: Movie) => boolean;
    sortFn?: (a: Movie, b: Movie) => number;
  }[] = [
    {
      slug: 'critically-acclaimed',
      name: 'Critically Acclaimed',
      predicate: (m) => m.voteAverage >= 7.6,
      sortFn: (a, b) => b.voteAverage - a.voteAverage,
    },
    {
      slug: 'action-sci-fi',
      name: 'Action & Sci-Fi',
      predicate: (m) =>
        m.genres.some((g) => g.slug === 'action' || g.slug === 'adventure' || g.slug === 'sci-fi'),
      sortFn: (a, b) => b.popularity - a.popularity,
    },
    {
      slug: 'thrillers-mystery',
      name: 'Thrillers & Mystery',
      predicate: (m) =>
        m.genres.some((g) => g.slug === 'thriller' || g.slug === 'crime' || g.slug === 'mystery'),
      sortFn: (a, b) => b.popularity - a.popularity,
    },
    {
      slug: 'acclaimed-drama',
      name: 'Acclaimed Drama',
      predicate: (m) =>
        m.genres.some((g) => g.slug === 'drama' || g.slug === 'history' || g.slug === 'war'),
      sortFn: (a, b) => b.voteAverage - a.voteAverage,
    },
    {
      slug: 'comedy-animation',
      name: 'Comedy & Animation',
      predicate: (m) =>
        m.genres.some((g) => g.slug === 'comedy' || g.slug === 'animation' || g.slug === 'family'),
      sortFn: (a, b) => b.popularity - a.popularity,
    },
  ];

  const rows: NetworkShowcaseRow[] = [];
  for (const def of definitions) {
    const row = pickRow(def.slug, def.name, def.predicate, def.sortFn);
    if (row) rows.push(row);
  }
  return rows;
}

interface TmdbPaginatedResponse {
  page?: number;
  results?: TmdbMediaRaw[];
  total_pages?: number;
  total_results?: number;
}

const DISCOVER_GENRE_MAP: Record<string, { movie: string; tv: string }> = {
  action: { movie: '28', tv: '10759' },
  adventure: { movie: '12', tv: '10759' },
  'action-adventure': { movie: '28|12', tv: '10759' },
  animation: { movie: '16', tv: '16' },
  comedy: { movie: '35', tv: '35' },
  crime: { movie: '80', tv: '80' },
  documentary: { movie: '99', tv: '99' },
  drama: { movie: '18', tv: '18' },
  family: { movie: '10751', tv: '10751' },
  fantasy: { movie: '14', tv: '10765' },
  history: { movie: '36', tv: '36|18' },
  horror: { movie: '27', tv: '9648|10765' },
  music: { movie: '10402', tv: '10402' },
  mystery: { movie: '9648', tv: '9648' },
  romance: { movie: '10749', tv: '10749|18' },
  'sci-fi': { movie: '878', tv: '10765' },
  'sci-fi-fantasy': { movie: '878|14', tv: '10765' },
  thriller: { movie: '53', tv: '80|9648' },
  war: { movie: '10752', tv: '10768' },
  western: { movie: '37', tv: '37' },
};

const DISCOVER_PROVIDER_MAP: Record<string, string> = {
  netflix: '8',
  'amazon prime video': '9|119',
  'prime video': '9|119',
  'disney+': '337',
  'disney plus': '337',
  'apple tv': '350|2',
  'apple tv+': '350|2',
  max: '1899|384',
  hbo: '1899|384',
  'hbo max': '1899|384',
  'hbo / max': '1899|384',
  hulu: '15',
  'paramount+': '531',
  'paramount plus': '531',
  peacock: '386|387',
  crunchyroll: '283',
  mubi: '11',
  'criterion channel': '258',
  fx: '384|15',
  amc: '526',
  showtime: '37|531',
  'amazon video': '10',
  'google play movies': '3',
  youtube: '192',
  vudu: '7',
  'fandango at home': '7',
  'microsoft store': '68',
};

const DISCOVER_TV_NETWORK_BY_SERVICE: Record<string, string> = {
  fx: '88',
  amc: '174',
  showtime: '67',
};

const BASELINE_FILTER_GENRES: Genre[] = [
  { id: 28, name: 'Action', slug: 'action' },
  { id: 12, name: 'Adventure', slug: 'adventure' },
  { id: 16, name: 'Animation', slug: 'animation' },
  { id: 35, name: 'Comedy', slug: 'comedy' },
  { id: 80, name: 'Crime', slug: 'crime' },
  { id: 99, name: 'Documentary', slug: 'documentary' },
  { id: 18, name: 'Drama', slug: 'drama' },
  { id: 14, name: 'Fantasy', slug: 'fantasy' },
  { id: 27, name: 'Horror', slug: 'horror' },
  { id: 9648, name: 'Mystery', slug: 'mystery' },
  { id: 10749, name: 'Romance', slug: 'romance' },
  { id: 878, name: 'Sci-Fi', slug: 'sci-fi' },
  { id: 53, name: 'Thriller', slug: 'thriller' },
];

const BASELINE_PROVIDERS = [
  'Apple TV+',
  'Criterion Channel',
  'Crunchyroll',
  'Disney+',
  'Hulu',
  'Max',
  'MUBI',
  'Netflix',
  'Paramount+',
  'Peacock',
  'Prime Video',
];

export interface CatalogQueryArgs {
  region?: string | null;
  mediaType?: string | null;
  genre?: string | null;
  provider?: string | null;
  studio?: string | null;
  network?: string | null;
  search?: string | null;
  sortBy?: string | null;
  page?: number | null;
}

export async function resolveStreamingPage(args: CatalogQueryArgs): Promise<StreamingPagePayload> {
  const start = performance.now();
  const region = normalizeRegion(args.region);
  const mediaTypeFilter = (args.mediaType?.trim().toUpperCase() || 'ALL') as
    | 'ALL'
    | MediaType;
  const genreFilter = args.genre?.trim().toLowerCase() || '';
  const providerFilter = args.provider?.trim().toLowerCase() || '';
  const studioFilter = args.studio?.trim().toLowerCase() || '';
  const matchedStudio =
    studioFilter && studioFilter !== 'all'
      ? STUDIO_REGISTRY.find(
          (s) =>
            s.slug === studioFilter ||
            String(s.id) === studioFilter ||
            s.discoverCompanies.split('|').includes(studioFilter)
        ) ?? null
      : null;
  const dynamicCompanyMatch =
    !matchedStudio && studioFilter && studioFilter !== 'all'
      ? studioFilter.match(/^(?:company-)?(\d+)$/)
      : null;
  const effectiveStudioCompanies =
    matchedStudio?.discoverCompanies ?? (dynamicCompanyMatch ? dynamicCompanyMatch[1] : null);
  const networkFilter = args.network?.trim().toLowerCase() || '';
  const matchedNetwork =
    networkFilter && networkFilter !== 'all'
      ? NETWORK_REGISTRY.find(
          (n) => n.slug === networkFilter || String(n.id) === networkFilter
        ) ?? null
      : null;
  const searchQuery = args.search?.trim().slice(0, 120) || '';
  const sortBy = (args.sortBy?.toUpperCase() as SortOption) || 'POPULARITY';
  const page =
    typeof args.page === 'number' && Number.isFinite(args.page) && args.page >= 1
      ? Math.min(500, Math.floor(args.page))
      : 1;

  const isUnfilteredHome =
    !searchQuery &&
    !effectiveStudioCompanies &&
    !matchedNetwork &&
    mediaTypeFilter === 'ALL' &&
    (!genreFilter || genreFilter === 'all') &&
    (!providerFilter || providerFilter === 'all');
  const isHomeShowcase = isUnfilteredHome && page === 1;

  const auth = getTmdbAuth();
  const homeCacheKey = isHomeShowcase ? `${region}:${sortBy}` : '';
  if (auth && homeCacheKey) {
    const cachedHome = getFreshCachedEntry(homePageCache, homeCacheKey);
    if (cachedHome) {
      return {
        ...cachedHome.payload,
        resolvedInMs: Number((performance.now() - start).toFixed(2)),
      };
    }
  }

  const catalogCacheKey = !isHomeShowcase
    ? `${region}|${mediaTypeFilter}|${genreFilter}|${providerFilter}|${studioFilter}|${networkFilter}|${searchQuery}|${sortBy}|${page}`
    : '';
  if (auth && catalogCacheKey) {
    const cachedCatalog = getFreshCachedEntry(catalogQueryCache, catalogCacheKey);
    if (cachedCatalog) {
      return {
        ...cachedCatalog.payload,
        resolvedInMs: Number((performance.now() - start).toFixed(2)),
      };
    }
  }

  const budget: SubrequestBudget = { used: 0, limit: 44 };
  const studiosPromise = resolveStudios();
  const networksPromise = resolveNetworks();

  if (auth) {
    // 1) Home showcase mode (Page 1, unfiltered ALL)
    if (isHomeShowcase) {
      const candidates: { id: number; mediaType: MediaType }[] = [];
      const [trendingMovies, nowPlayingMovies, topRatedMovies, trendingTv, topRatedTv] =
        await Promise.all([
          tmdbFetch<TmdbPaginatedResponse>(
            '/trending/movie/week',
            { language: 'en-US' },
            budget
          ),
          tmdbFetch<TmdbPaginatedResponse>(
            '/movie/now_playing',
            { language: 'en-US', page: '1' },
            budget
          ),
          tmdbFetch<TmdbPaginatedResponse>(
            '/movie/top_rated',
            { language: 'en-US', page: '1' },
            budget
          ),
          tmdbFetch<TmdbPaginatedResponse>(
            '/trending/tv/week',
            { language: 'en-US' },
            budget
          ),
          tmdbFetch<TmdbPaginatedResponse>(
            '/tv/top_rated',
            { language: 'en-US', page: '1' },
            budget
          ),
        ]);

      const showcasePools: ShowcasePoolInput = {
        topRatedMovies: topRatedMovies?.results ?? [],
        trendingMovies: trendingMovies?.results ?? [],
        nowPlayingMovies: nowPlayingMovies?.results ?? [],
        topRatedTv: topRatedTv?.results ?? [],
        trendingTv: trendingTv?.results ?? [],
      };

      const moviePool = [
        ...(trendingMovies?.results ?? []).slice(0, 8),
        ...(nowPlayingMovies?.results ?? []).slice(0, 6),
      ];
      const tvPool = [
        ...(trendingTv?.results ?? []).slice(0, 8),
        ...(topRatedTv?.results ?? []).slice(0, 6),
      ];

      const seenMovie = new Set<number>();
      const seenTv = new Set<number>();
      const dedupedMovies: number[] = [];
      const dedupedTv: number[] = [];

      for (const m of moviePool) {
        if (!seenMovie.has(m.id)) {
          seenMovie.add(m.id);
          dedupedMovies.push(m.id);
        }
      }
      for (const t of tvPool) {
        if (!seenTv.has(t.id)) {
          seenTv.add(t.id);
          dedupedTv.push(t.id);
        }
      }

      const maxLen = Math.max(dedupedMovies.length, dedupedTv.length);
      for (let i = 0; i < maxLen; i++) {
        if (dedupedMovies[i] && candidates.length < 20) {
          candidates.push({ id: dedupedMovies[i], mediaType: 'MOVIE' });
        }
        if (dedupedTv[i] && candidates.length < 20) {
          candidates.push({ id: dedupedTv[i], mediaType: 'SERIES' });
        }
      }

      if (candidates.length > 0) {
        const detailedRaw = await mapWithConcurrency(candidates, 5, async (item) => {
          const isSeriesItem = item.mediaType === 'SERIES';
          const endpoint = isSeriesItem ? `/tv/${item.id}` : `/movie/${item.id}`;
          const raw = await tmdbFetch<TmdbMediaRaw>(
            endpoint,
            {
              append_to_response: isSeriesItem
                ? 'credits,videos,watch/providers,recommendations,similar,images,season/1'
                : 'credits,videos,watch/providers,recommendations,similar,images',
              include_image_language: 'en,xx,null',
            },
            budget
          );
          return raw ? { raw, mediaType: item.mediaType } : null;
        });

        let items = detailedRaw
          .filter((d): d is { raw: TmdbMediaRaw; mediaType: MediaType } => Boolean(d))
          .map((d, idx) => mapTmdbMedia(d.raw, d.mediaType, region, idx));

        if (items.length > 0) {
          const providerSet = new Set<string>(BASELINE_PROVIDERS);
          const genreMap = new Map<string, Genre & { count: number }>();

          for (const g of BASELINE_FILTER_GENRES) {
            genreMap.set(g.slug, { ...g, count: 0 });
          }

          for (const m of items) {
            for (const g of m.genres) {
              const existing = genreMap.get(g.slug);
              if (existing) existing.count += 1;
              else genreMap.set(g.slug, { ...g, count: 1 });
            }
            for (const p of [...m.watchAvailability.flatrate, ...m.watchAvailability.rent]) {
              providerSet.add(p.providerName);
            }
          }

          const featured = items[0];
          if (sortBy === 'RATING') {
            items = [...items].sort((a, b) => b.voteAverage - a.voteAverage);
          } else if (sortBy === 'RELEASE_YEAR') {
            items = [...items].sort((a, b) => b.releaseYear - a.releaseYear);
          } else {
            items = [...items].sort((a, b) => b.popularity - a.popularity);
          }

          const hydratedById = new Map(items.map((m) => [m.id, m]));
          const [studios, networks] = await Promise.all([studiosPromise, networksPromise]);
          const networkRows = buildCuratedShowcaseRows(region, hydratedById, items, showcasePools);

          const livePayload: StreamingPagePayload = {
            featured,
            movies: items,
            totalCount: items.length,
            page: 1,
            totalPages: 500,
            hasMore: true,
            genres: Array.from(genreMap.values()),
            availableProviders: Array.from(providerSet).sort(),
            studios,
            networks,
            networkRows,
            region,
            dataSource: 'TMDB_LIVE',
            resolvedInMs: Number((performance.now() - start).toFixed(2)),
          };

          if (homeCacheKey) {
            setBoundedCache(
              homePageCache,
              homeCacheKey,
              {
                expiresAt: Date.now() + TMDB_CACHE_TTL_MS,
                payload: livePayload,
              },
              HOME_CACHE_MAX_ENTRIES
            );
          }

          return livePayload;
        }
      }
    } else {
      // 2) Paginated / Filtered Grid Mode (Movies / Series / Popular / Studios / Networks / Page > 1)
      const genreMapping =
        genreFilter && genreFilter !== 'all' ? DISCOVER_GENRE_MAP[genreFilter] ?? null : null;
      const tmdbProviderId =
        providerFilter && providerFilter !== 'all'
          ? DISCOVER_PROVIDER_MAP[providerFilter] ?? null
          : null;
      const tvNetworkByService =
        providerFilter && providerFilter !== 'all'
          ? DISCOVER_TV_NETWORK_BY_SERVICE[providerFilter] ?? null
          : null;
      const todayIso = new Date().toISOString().slice(0, 10);
      const effectiveMedia: 'ALL' | MediaType = mediaTypeFilter;

      const discoverList: { raw: TmdbMediaRaw; mediaType: MediaType }[] = [];
      let totalPages = 1;
      let totalResults = 0;

      if (searchQuery) {
        const searchRes = await tmdbFetch<TmdbPaginatedResponse>(
          '/search/multi',
          {
            query: searchQuery,
            include_adult: 'false',
            language: 'en-US',
            page: String(page),
          },
          budget
        );
        for (const r of searchRes?.results ?? []) {
          if (r.media_type === 'movie' || r.media_type === 'tv') {
            const mt: MediaType = r.media_type === 'tv' ? 'SERIES' : 'MOVIE';
            if (effectiveMedia === 'ALL' || effectiveMedia === mt) {
              discoverList.push({ raw: r, mediaType: mt });
            }
          }
        }
        totalPages = Math.min(searchRes?.total_pages ?? 1, 500);
        totalResults = searchRes?.total_results ?? discoverList.length;
      } else if (effectiveMedia === 'MOVIE') {
        const movieParams: Record<string, string> = {
          sort_by:
            sortBy === 'RATING'
              ? 'vote_average.desc'
              : sortBy === 'RELEASE_YEAR'
              ? 'primary_release_date.desc'
              : 'popularity.desc',
          include_adult: 'false',
          language: 'en-US',
          page: String(page),
        };
        if (sortBy === 'RATING') {
          movieParams['vote_count.gte'] = '200';
        } else if (sortBy === 'RELEASE_YEAR') {
          movieParams['primary_release_date.lte'] = todayIso;
          movieParams['vote_count.gte'] = '5';
        }
        if (genreMapping) {
          movieParams.with_genres = genreMapping.movie;
        }
        if (effectiveStudioCompanies) {
          movieParams.with_companies = effectiveStudioCompanies;
        }
        if (tmdbProviderId) {
          movieParams.with_watch_providers = tmdbProviderId;
          movieParams.watch_region = region === 'ALL' ? 'US' : region;
        } else if (matchedNetwork) {
          movieParams.with_watch_providers = matchedNetwork.discoverMovieProviders;
          movieParams.watch_region = region === 'ALL' ? 'US' : region;
        }

        const res = await tmdbFetch<TmdbPaginatedResponse>('/discover/movie', movieParams, budget);
        const resultsWithPoster = (res?.results ?? []).filter((r) => Boolean(r.poster_path));
        const finalRaw =
          resultsWithPoster.length > 0 ? resultsWithPoster : res?.results ?? [];
        for (const r of finalRaw) {
          discoverList.push({ raw: r, mediaType: 'MOVIE' });
        }
        totalPages = Math.min(res?.total_pages ?? 1, 500);
        totalResults = res?.total_results ?? discoverList.length;
      } else if (effectiveMedia === 'SERIES') {
        const tvParams: Record<string, string> = {
          sort_by:
            sortBy === 'RATING'
              ? 'vote_average.desc'
              : sortBy === 'RELEASE_YEAR'
              ? 'first_air_date.desc'
              : 'popularity.desc',
          include_adult: 'false',
          language: 'en-US',
          page: String(page),
        };
        if (sortBy === 'RATING') {
          tvParams['vote_count.gte'] = '100';
        } else if (sortBy === 'RELEASE_YEAR') {
          tvParams['first_air_date.lte'] = todayIso;
          tvParams['vote_count.gte'] = '5';
        }
        if (genreMapping) {
          tvParams.with_genres = genreMapping.tv;
        }
        if (effectiveStudioCompanies) {
          tvParams.with_companies = effectiveStudioCompanies;
        }
        if (matchedNetwork) {
          tvParams.with_networks = matchedNetwork.discoverNetworks;
        } else if (tvNetworkByService) {
          tvParams.with_networks = tvNetworkByService;
        } else if (tmdbProviderId) {
          tvParams.with_watch_providers = tmdbProviderId;
          tvParams.watch_region = region === 'ALL' ? 'US' : region;
        }

        const res = await tmdbFetch<TmdbPaginatedResponse>('/discover/tv', tvParams, budget);
        const resultsWithPoster = (res?.results ?? []).filter((r) => Boolean(r.poster_path));
        const finalRaw =
          resultsWithPoster.length > 0 ? resultsWithPoster : res?.results ?? [];
        for (const r of finalRaw) {
          discoverList.push({ raw: r, mediaType: 'SERIES' });
        }
        totalPages = Math.min(res?.total_pages ?? 1, 500);
        totalResults = res?.total_results ?? discoverList.length;
      } else {
        // effectiveMedia === 'ALL'
        const isPurePopularTrending =
          !effectiveStudioCompanies &&
          !matchedNetwork &&
          !genreMapping &&
          !tmdbProviderId &&
          sortBy === 'POPULARITY';

        if (isPurePopularTrending) {
          const res = await tmdbFetch<TmdbPaginatedResponse>(
            '/trending/all/week',
            { language: 'en-US', page: String(page) },
            budget
          );
          for (const r of res?.results ?? []) {
            if ((r.media_type === 'movie' || r.media_type === 'tv') && r.poster_path) {
              discoverList.push({
                raw: r,
                mediaType: r.media_type === 'tv' ? 'SERIES' : 'MOVIE',
              });
            }
          }
          totalPages = Math.min(res?.total_pages ?? 1, 500);
          totalResults = res?.total_results ?? discoverList.length;
        } else {
          const movieParams: Record<string, string> = {
            sort_by:
              sortBy === 'RATING'
                ? 'vote_average.desc'
                : sortBy === 'RELEASE_YEAR'
                ? 'primary_release_date.desc'
                : 'popularity.desc',
            include_adult: 'false',
            language: 'en-US',
            page: String(page),
          };
          const tvParams: Record<string, string> = {
            sort_by:
              sortBy === 'RATING'
                ? 'vote_average.desc'
                : sortBy === 'RELEASE_YEAR'
                ? 'first_air_date.desc'
                : 'popularity.desc',
            include_adult: 'false',
            language: 'en-US',
            page: String(page),
          };
          if (sortBy === 'RATING') {
            movieParams['vote_count.gte'] = '200';
            tvParams['vote_count.gte'] = '100';
          } else if (sortBy === 'RELEASE_YEAR') {
            movieParams['primary_release_date.lte'] = todayIso;
            movieParams['vote_count.gte'] = '5';
            tvParams['first_air_date.lte'] = todayIso;
            tvParams['vote_count.gte'] = '5';
          }
          if (genreMapping) {
            movieParams.with_genres = genreMapping.movie;
            tvParams.with_genres = genreMapping.tv;
          }
          if (effectiveStudioCompanies) {
            movieParams.with_companies = effectiveStudioCompanies;
            tvParams.with_companies = effectiveStudioCompanies;
          }
          if (matchedNetwork) {
            movieParams.with_watch_providers = matchedNetwork.discoverMovieProviders;
            movieParams.watch_region = region === 'ALL' ? 'US' : region;
            tvParams.with_networks = matchedNetwork.discoverNetworks;
          } else if (tmdbProviderId) {
            movieParams.with_watch_providers = tmdbProviderId;
            movieParams.watch_region = region === 'ALL' ? 'US' : region;
            if (tvNetworkByService) {
              tvParams.with_networks = tvNetworkByService;
            } else {
              tvParams.with_watch_providers = tmdbProviderId;
              tvParams.watch_region = region === 'ALL' ? 'US' : region;
            }
          }

          const [movieRes, tvRes] = await Promise.all([
            tmdbFetch<TmdbPaginatedResponse>('/discover/movie', movieParams, budget),
            tmdbFetch<TmdbPaginatedResponse>('/discover/tv', tvParams, budget),
          ]);

          const mList = (movieRes?.results ?? []).filter((r) => Boolean(r.poster_path));
          const tList = (tvRes?.results ?? []).filter((r) => Boolean(r.poster_path));
          const maxLen = Math.max(mList.length, tList.length);
          for (let i = 0; i < maxLen; i++) {
            if (mList[i] && discoverList.length < 20) {
              discoverList.push({ raw: mList[i], mediaType: 'MOVIE' });
            }
            if (tList[i] && discoverList.length < 20) {
              discoverList.push({ raw: tList[i], mediaType: 'SERIES' });
            }
          }
          totalPages = Math.min(
            Math.max(movieRes?.total_pages ?? 1, tvRes?.total_pages ?? 1),
            500
          );
          totalResults =
            (movieRes?.total_results ?? mList.length) +
            (tvRes?.total_results ?? tList.length);
        }
      }

      // Filtered / Paginated discover pages map directly from the list response (~80ms single request);
      // MovieDetailModal hydrates full credits/trailers/seasons on demand when a card is opened.
      const items = discoverList.map((item, idx) =>
        mapTmdbMedia(item.raw, item.mediaType, region, idx)
      );
      const [studios, networks] = await Promise.all([studiosPromise, networksPromise]);

      if (items.length > 0 || page > 1) {
        const providerSet = new Set<string>(BASELINE_PROVIDERS);
        const genreMap = new Map<string, Genre & { count: number }>();

        for (const g of BASELINE_FILTER_GENRES) {
          genreMap.set(g.slug, { ...g, count: 0 });
        }

        for (const m of items) {
          for (const g of m.genres) {
            const existing = genreMap.get(g.slug);
            if (existing) existing.count += 1;
            else genreMap.set(g.slug, { ...g, count: 1 });
          }
          for (const p of [...m.watchAvailability.flatrate, ...m.watchAvailability.rent]) {
            providerSet.add(p.providerName);
          }
        }

        const fallbackFeatured = hydrateCuratedMovie(CURATED_MOVIES[0], region);
        const filteredPayload: StreamingPagePayload = {
          featured: items[0] ?? fallbackFeatured,
          movies: items,
          totalCount: totalResults || items.length,
          page,
          totalPages,
          hasMore: page < totalPages && items.length > 0,
          genres: Array.from(genreMap.values()),
          availableProviders: Array.from(providerSet).sort(),
          studios,
          networks,
          networkRows: [],
          region,
          dataSource: 'TMDB_LIVE',
          resolvedInMs: Number((performance.now() - start).toFixed(2)),
        };

        if (catalogCacheKey) {
          setBoundedCache(
            catalogQueryCache,
            catalogCacheKey,
            {
              expiresAt: Date.now() + TMDB_CACHE_TTL_MS,
              payload: filteredPayload,
            },
            CATALOG_CACHE_MAX_ENTRIES
          );
        }

        return filteredPayload;
      }
    }
  }

  // Fallback to curated Node.js SSR catalog (Movies + Series)
  const allHydrated = CURATED_MOVIES.map((entry) => hydrateCuratedMovie(entry, region));
  const providerSet = new Set<string>();
  const genreCounts = new Map<string, Genre & { count: number }>();

  for (const m of allHydrated) {
    for (const g of m.genres) {
      const existing = genreCounts.get(g.slug);
      if (existing) existing.count += 1;
      else genreCounts.set(g.slug, { ...g, count: 1 });
    }
    for (const p of m.watchAvailability.flatrate) {
      providerSet.add(p.providerName);
    }
  }

  let filtered = allHydrated;

  if (mediaTypeFilter === 'MOVIE' || mediaTypeFilter === 'SERIES') {
    filtered = filtered.filter((m) => m.mediaType === mediaTypeFilter);
  }

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.director.toLowerCase().includes(q) ||
        m.overview.toLowerCase().includes(q) ||
        m.genres.some((g) => g.name.toLowerCase().includes(q)) ||
        m.cast.some((c) => c.name.toLowerCase().includes(q))
    );
  }

  if (genreFilter && genreFilter !== 'all') {
    filtered = filtered.filter((m) => m.genres.some((g) => g.slug === genreFilter));
  }

  if (providerFilter && providerFilter !== 'all') {
    filtered = filtered.filter((m) =>
      [...m.watchAvailability.flatrate, ...m.watchAvailability.rent, ...m.watchAvailability.buy].some(
        (p) => p.providerName.toLowerCase() === providerFilter
      )
    );
  }

  if (matchedNetwork) {
    const netName = matchedNetwork.name.toLowerCase();
    filtered = filtered.filter((m) =>
      [...m.watchAvailability.flatrate, ...m.watchAvailability.rent, ...m.watchAvailability.buy].some(
        (p) => {
          const pName = p.providerName.toLowerCase();
          return (
            pName.includes(netName) ||
            (netName === 'hbo' && (pName === 'max' || pName.includes('hbo')))
          );
        }
      )
    );
  }

  if (effectiveStudioCompanies) {
    const companyIds = new Set(
      effectiveStudioCompanies
        .split('|')
        .map((id) => Number.parseInt(id, 10))
        .filter((id) => Number.isFinite(id))
    );
    const studioNameLower = matchedStudio?.name.toLowerCase() ?? '';
    filtered = filtered.filter(
      (m) =>
        m.productionCompanies?.some(
          (c) =>
            companyIds.has(c.id) ||
            (studioNameLower && c.name.toLowerCase().includes(studioNameLower))
        ) ?? false
    );
  }

  if (sortBy === 'RATING') {
    filtered = [...filtered].sort((a, b) => b.voteAverage - a.voteAverage);
  } else if (sortBy === 'RELEASE_YEAR') {
    filtered = [...filtered].sort((a, b) => b.releaseYear - a.releaseYear);
  } else {
    filtered = [...filtered].sort((a, b) => b.popularity - a.popularity);
  }

  const hydratedById = new Map(allHydrated.map((m) => [m.id, m]));
  const [studios, networks] = await Promise.all([studiosPromise, networksPromise]);
  const networkRows = isHomeShowcase
    ? buildCuratedShowcaseRows(region, hydratedById, allHydrated)
    : [];

  return {
    featured: allHydrated[0],
    movies: page === 1 ? filtered : [],
    totalCount: filtered.length,
    page,
    totalPages: 1,
    hasMore: false,
    genres: Array.from(genreCounts.values()),
    availableProviders: Array.from(providerSet).sort(),
    studios,
    networks,
    networkRows,
    region,
    dataSource: 'CURATED_NODE_CATALOG',
    resolvedInMs: Number((performance.now() - start).toFixed(2)),
  };
}

export async function resolveTvSeason(
  seriesId: string,
  seasonNumber: number
): Promise<TvSeason | null> {
  const cleanId = seriesId.trim();
  const safeSeason = Number.isFinite(seasonNumber) ? Math.max(0, Math.floor(seasonNumber)) : 1;

  if (cleanId.startsWith('tmdb-tv-')) {
    const numericId = Number.parseInt(cleanId.replace('tmdb-tv-', ''), 10);
    if (Number.isFinite(numericId) && numericId > 0) {
      const seasonRaw = await tmdbFetch<TmdbSeasonDetailRaw>(
        `/tv/${numericId}/season/${safeSeason}`,
        { language: 'en-US' }
      );
      if (seasonRaw) {
        const seasonNum = seasonRaw.season_number ?? safeSeason;
        return {
          id: seasonRaw.id ?? numericId * 100 + seasonNum,
          seasonNumber: seasonNum,
          name: seasonRaw.name || `Season ${seasonNum}`,
          overview: seasonRaw.overview || '',
          airDate: seasonRaw.air_date ?? null,
          episodes: (seasonRaw.episodes ?? []).map((ep) => ({
            id: ep.id ?? numericId * 10000 + seasonNum * 100 + ep.episode_number,
            episodeNumber: ep.episode_number,
            seasonNumber: ep.season_number ?? seasonNum,
            name: ep.name || `Episode ${ep.episode_number}`,
            overview: ep.overview || '',
            airDate: ep.air_date ?? null,
            runtimeMinutes: ep.runtime ?? null,
            stillUrl: ep.still_path ? `${TMDB_IMAGE_BASE}/w500${ep.still_path}` : null,
            voteAverage: Number((ep.vote_average ?? 0).toFixed(1)),
          })),
        };
      }
    }
  }

  const curated = CURATED_MOVIES.find(
    (m) => m.id === cleanId || String(m.tmdbId) === cleanId
  );
  if (!curated || curated.mediaType !== 'SERIES') return null;
  return buildCuratedSeason(curated, safeSeason);
}

export async function resolveMovieById(id: string, regionInput?: string | null): Promise<Movie | null> {
  const region = normalizeRegion(regionInput);
  const cleanId = id.trim();

  if (cleanId.startsWith('tmdb-tv-')) {
    const numericId = Number.parseInt(cleanId.replace('tmdb-tv-', ''), 10);
    if (Number.isFinite(numericId) && numericId > 0) {
      const raw = await tmdbFetch<TmdbMediaRaw>(`/tv/${numericId}`, {
        append_to_response: 'credits,videos,watch/providers,recommendations,similar,images,season/1',
        include_image_language: 'en,xx,null',
      });
      if (raw) {
        const mapped = mapTmdbMedia(raw, 'SERIES', region);
        if (!mapped.initialSeason && mapped.seasons && mapped.seasons.length > 0) {
          mapped.initialSeason = await resolveTvSeason(
            mapped.id,
            mapped.seasons[0].seasonNumber
          );
        }
        return mapped;
      }
    }
  }

  if (cleanId.startsWith('tmdb-')) {
    const numericId = Number.parseInt(cleanId.replace('tmdb-', ''), 10);
    if (Number.isFinite(numericId) && numericId > 0) {
      const raw = await tmdbFetch<TmdbMediaRaw>(`/movie/${numericId}`, {
        append_to_response: 'credits,videos,watch/providers,recommendations,similar,images',
        include_image_language: 'en,xx,null',
      });
      if (raw) {
        return mapTmdbMedia(raw, 'MOVIE', region);
      }
    }
  }

  const curated = CURATED_MOVIES.find(
    (m) => m.id === cleanId || String(m.tmdbId) === cleanId
  );
  if (!curated) return null;
  return hydrateCuratedMovie(curated, region);
}

interface TmdbCollectionRaw {
  id: number;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  parts?: TmdbMediaRaw[];
}

export async function resolveMovieCollection(collectionId: number): Promise<MovieCollection | null> {
  if (!Number.isFinite(collectionId) || collectionId <= 0) return null;
  const safeId = Math.floor(collectionId);

  const raw = await tmdbFetch<TmdbCollectionRaw>(`/collection/${safeId}`, {
    language: 'en-US',
  });
  if (!raw || !raw.id) return null;

  const parts: MovieSummary[] = (raw.parts ?? [])
    .filter((part) => Boolean(part && part.id && (part.title || part.name)))
    .map((part, idx) => {
      const dateStr = part.release_date || '9999-12-31';
      const parsedYear = Number.parseInt(dateStr.slice(0, 4), 10);
      return {
        id: `tmdb-${part.id}`,
        tmdbId: part.id,
        mediaType: 'MOVIE' as const,
        seasonsCount: null,
        title: part.title || part.name || 'Untitled',
        releaseDate: part.release_date || '',
        releaseYear: Number.isFinite(parsedYear) ? parsedYear : 2026,
        runtimeMinutes: 120,
        voteAverage: Number((part.vote_average ?? 0).toFixed(1)),
        director: 'TMDB Collection',
        posterUrl: part.poster_path ? `${TMDB_IMAGE_BASE}/w500${part.poster_path}` : null,
        posterTheme: FALLBACK_THEMES[idx % FALLBACK_THEMES.length],
        genres: [],
        primaryProviders: [],
      };
    })
    .sort((a, b) => {
      const aDate = a.releaseDate || '9999-12-31';
      const bDate = b.releaseDate || '9999-12-31';
      return aDate.localeCompare(bDate);
    });

  return {
    id: raw.id,
    name: raw.name || 'Collection',
    overview: raw.overview || '',
    posterUrl: raw.poster_path ? `${TMDB_IMAGE_BASE}/w500${raw.poster_path}` : null,
    backdropUrl: raw.backdrop_path ? `${TMDB_IMAGE_BASE}/w1280${raw.backdrop_path}` : null,
    parts,
  };
}

const GENRE_SEARCH_KEYWORDS: {
  aliases: string[];
  movieGenreId: number;
  tvGenreId: number;
}[] = [
  { aliases: ['action', 'adventure'], movieGenreId: 28, tvGenreId: 10759 },
  { aliases: ['sci-fi', 'scifi', 'sci fi', 'science fiction'], movieGenreId: 878, tvGenreId: 10765 },
  { aliases: ['horror', 'scary'], movieGenreId: 27, tvGenreId: 9648 },
  { aliases: ['thriller', 'suspense'], movieGenreId: 53, tvGenreId: 80 },
  { aliases: ['animation', 'animated', 'anime'], movieGenreId: 16, tvGenreId: 16 },
  { aliases: ['comedy', 'funny'], movieGenreId: 35, tvGenreId: 35 },
  { aliases: ['drama'], movieGenreId: 18, tvGenreId: 18 },
  { aliases: ['documentary', 'doc'], movieGenreId: 99, tvGenreId: 99 },
  { aliases: ['mystery'], movieGenreId: 9648, tvGenreId: 9648 },
  { aliases: ['fantasy'], movieGenreId: 14, tvGenreId: 10765 },
  { aliases: ['crime'], movieGenreId: 80, tvGenreId: 80 },
  { aliases: ['romance', 'romantic'], movieGenreId: 10749, tvGenreId: 18 },
];

export async function resolveSearchCatalog(
  queryInput: string,
  mediaTypeInput?: string | null,
  regionInput?: string | null
): Promise<Movie[]> {
  const query = queryInput.trim().slice(0, 120);
  if (!query) return [];

  const region = normalizeRegion(regionInput);
  const upperMedia = (mediaTypeInput ?? 'ALL').trim().toUpperCase();
  const mediaFilter: 'ALL' | MediaType =
    upperMedia === 'MOVIE' || upperMedia === 'SERIES' ? upperMedia : 'ALL';
  const auth = getTmdbAuth();
  const normalizedQuery = query.toLowerCase();

  if (auth) {
    const budget: SubrequestBudget = { used: 0, limit: 12 };
    const matchedGenre = GENRE_SEARCH_KEYWORDS.find((g) =>
      g.aliases.some((alias) => normalizedQuery === alias)
    );

    const collected: { raw: TmdbMediaRaw; mediaType: MediaType }[] = [];
    const seenKeys = new Set<string>();
    const pushItem = (raw: TmdbMediaRaw, mediaType: MediaType) => {
      if (!raw || typeof raw.id !== 'number') return;
      if (mediaFilter !== 'ALL' && mediaType !== mediaFilter) return;
      const key = `${mediaType}:${raw.id}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      collected.push({ raw, mediaType });
    };

    if (matchedGenre) {
      const [movieDisc, tvDisc] = await Promise.all([
        mediaFilter === 'SERIES'
          ? Promise.resolve(null)
          : tmdbFetch<{ results: TmdbMediaRaw[] }>(
              '/discover/movie',
              {
                with_genres: String(matchedGenre.movieGenreId),
                sort_by: 'popularity.desc',
                'vote_count.gte': '50',
                include_adult: 'false',
                language: 'en-US',
                page: '1',
              },
              budget
            ),
        mediaFilter === 'MOVIE'
          ? Promise.resolve(null)
          : tmdbFetch<{ results: TmdbMediaRaw[] }>(
              '/discover/tv',
              {
                with_genres: String(matchedGenre.tvGenreId),
                sort_by: 'popularity.desc',
                'vote_count.gte': '30',
                include_adult: 'false',
                language: 'en-US',
                page: '1',
              },
              budget
            ),
      ]);
      const mResults = movieDisc?.results ?? [];
      const tResults = tvDisc?.results ?? [];
      const maxLen = Math.max(mResults.length, tResults.length);
      for (let i = 0; i < maxLen; i++) {
        if (mResults[i]) pushItem(mResults[i], 'MOVIE');
        if (tResults[i]) pushItem(tResults[i], 'SERIES');
      }
    } else {
      const searchRes = await tmdbFetch<{ results: TmdbMediaRaw[] }>(
        '/search/multi',
        {
          query,
          include_adult: 'false',
          language: 'en-US',
          page: '1',
        },
        budget
      );

      for (const r of searchRes?.results ?? []) {
        if (r.media_type === 'movie' || r.media_type === 'tv') {
          pushItem(r, r.media_type === 'tv' ? 'SERIES' : 'MOVIE');
        } else if (r.media_type === 'person' && Array.isArray(r.known_for)) {
          for (const kf of r.known_for) {
            if (kf.media_type === 'movie' || kf.media_type === 'tv') {
              pushItem(kf, kf.media_type === 'tv' ? 'SERIES' : 'MOVIE');
            }
          }
        }
      }

      if (mediaFilter !== 'ALL' && collected.length < 8) {
        const extraRes = await tmdbFetch<{ results: TmdbMediaRaw[] }>(
          mediaFilter === 'MOVIE' ? '/search/movie' : '/search/tv',
          {
            query,
            include_adult: 'false',
            language: 'en-US',
            page: '1',
          },
          budget
        );
        for (const r of extraRes?.results ?? []) {
          pushItem(r, mediaFilter);
        }
      }
    }

    if (collected.length > 0) {
      const ranked = [...collected]
        .sort((a, b) => {
          const aTitle = (a.raw.title || a.raw.name || '').toLowerCase();
          const bTitle = (b.raw.title || b.raw.name || '').toLowerCase();
          const aExact = aTitle === normalizedQuery ? 2 : aTitle.startsWith(normalizedQuery) ? 1 : 0;
          const bExact = bTitle === normalizedQuery ? 2 : bTitle.startsWith(normalizedQuery) ? 1 : 0;
          if (aExact !== bExact) return bExact - aExact;
          const aHasArt = a.raw.poster_path ? 1 : 0;
          const bHasArt = b.raw.poster_path ? 1 : 0;
          if (aHasArt !== bHasArt) return bHasArt - aHasArt;
          return (b.raw.popularity ?? 0) - (a.raw.popularity ?? 0);
        })
        .slice(0, 16);

      // Enrich top 6 matches with full credits/trailers/providers for instant Play & rich badges
      const topToEnrich = ranked.slice(0, 6);
      const enrichedTop = await mapWithConcurrency(topToEnrich, 5, async (entry, idx) => {
        const isSeriesItem = entry.mediaType === 'SERIES';
        const detail = await tmdbFetch<TmdbMediaRaw>(
          isSeriesItem ? `/tv/${entry.raw.id}` : `/movie/${entry.raw.id}`,
          {
            append_to_response: 'credits,videos,watch/providers,images',
            include_image_language: 'en,xx,null',
          },
          budget
        );
        return mapTmdbMedia(detail ?? entry.raw, entry.mediaType, region, idx);
      });

      const restMapped = ranked
        .slice(6)
        .map((entry, idx) => mapTmdbMedia(entry.raw, entry.mediaType, region, idx + 6));

      return [...enrichedTop, ...restMapped];
    }
  }

  // Fallback across curated catalog
  return CURATED_MOVIES.map((entry) => hydrateCuratedMovie(entry, region)).filter((m) => {
    if (mediaFilter !== 'ALL' && m.mediaType !== mediaFilter) return false;
    return (
      m.title.toLowerCase().includes(normalizedQuery) ||
      m.director.toLowerCase().includes(normalizedQuery) ||
      m.overview.toLowerCase().includes(normalizedQuery) ||
      m.genres.some((g) => g.name.toLowerCase().includes(normalizedQuery)) ||
      m.cast.some((c) => c.name.toLowerCase().includes(normalizedQuery))
    );
  });
}
