'use client';

import Image from 'next/image';
import { ChevronDown, Film, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  CLIENT_CATALOG_APPEND_QUERY,
  fetchCatalogSliceCached,
  fetchMovieDetailCached,
  getCachedCatalogSlice,
  getCachedMovieDetail,
  prefetchCatalogSlice,
  runGraphQLRequest,
} from '@/lib/graphql-client';
import { validateStreamingUrl } from '@/lib/streaming-url';
import type {
  Episode,
  GraphQLTrace,
  Movie,
  Network,
  ProductionCompany,
  SortOption,
  StreamingPagePayload,
  Studio,
  VideoAsset,
} from '@/lib/types';
import CinemaPlayerModal from './CinemaPlayerModal';
import GraphQLInspectorDrawer from './GraphQLInspectorDrawer';
import HeroSpotlight from './HeroSpotlight';
import MobileFloatingNav from './MobileFloatingNav';
import MovieCard from './MovieCard';
import MovieDetailModal from './MovieDetailModal';
import MovieRow from './MovieRow';
import SearchModal from './SearchModal';
import SettingsModal, {
  DEFAULT_PREFERENCES,
  type UserPreferences,
} from './SettingsModal';
import StudioRow from './StudioRow';
import TopNav, { type NavSection } from './TopNav';

interface StreamingWorkspaceProps {
  initialData: StreamingPagePayload;
}

type MediaFilter = 'ALL' | 'MOVIE' | 'SERIES';

const SHOWCASE_GENRE_MAP: Record<string, string> = {
  'action-sci-fi': 'action',
  'thrillers-mystery': 'thriller',
  'acclaimed-drama': 'drama',
  'comedy-animation': 'comedy',
};

const WATCHLIST_STORAGE_KEY = 'kinoframe_watchlist_ids';
const WATCHLIST_EVENT = 'kinoframe-watchlist-change';
const EMPTY_WATCHLIST: string[] = [];
let cachedRawWatchlist: string | null = null;
let cachedParsedWatchlist: string[] = EMPTY_WATCHLIST;

function subscribeWatchlist(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(WATCHLIST_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(WATCHLIST_EVENT, callback);
  };
}

function getWatchlistSnapshot(): string[] {
  try {
    const raw = window.localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (raw === cachedRawWatchlist) {
      return cachedParsedWatchlist;
    }
    cachedRawWatchlist = raw;
    if (!raw) {
      cachedParsedWatchlist = EMPTY_WATCHLIST;
      return EMPTY_WATCHLIST;
    }
    const parsed = JSON.parse(raw);
    cachedParsedWatchlist = Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : EMPTY_WATCHLIST;
    return cachedParsedWatchlist;
  } catch {
    return EMPTY_WATCHLIST;
  }
}

function getServerWatchlistSnapshot(): string[] {
  return EMPTY_WATCHLIST;
}

const PREFS_STORAGE_KEY = 'kflow_user_preferences';
const PREFS_EVENT = 'kflow-preferences-change';
let cachedRawPrefs: string | null = null;
let cachedParsedPrefs: UserPreferences = DEFAULT_PREFERENCES;

function subscribePreferences(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(PREFS_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(PREFS_EVENT, callback);
  };
}

function getPreferencesSnapshot(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw === cachedRawPrefs) {
      return cachedParsedPrefs;
    }
    cachedRawPrefs = raw;
    if (!raw) {
      cachedParsedPrefs = DEFAULT_PREFERENCES;
      return DEFAULT_PREFERENCES;
    }
    const parsed = JSON.parse(raw) as Partial<UserPreferences> & {
      customMovieStreamingUrl?: string;
      customTvStreamingUrl?: string;
    };
    const fallbackUrl =
      (typeof parsed.customMovieStreamingUrl === 'string' && parsed.customMovieStreamingUrl) ||
      (typeof parsed.customTvStreamingUrl === 'string' && parsed.customTvStreamingUrl) ||
      '';
    cachedParsedPrefs = {
      autoplayHero:
        typeof parsed.autoplayHero === 'boolean'
          ? parsed.autoplayHero
          : DEFAULT_PREFERENCES.autoplayHero,
      defaultSubtitles:
        typeof parsed.defaultSubtitles === 'boolean'
          ? parsed.defaultSubtitles
          : DEFAULT_PREFERENCES.defaultSubtitles,
      defaultQuality:
        parsed.defaultQuality === '1080p' ||
        parsed.defaultQuality === '720p' ||
        parsed.defaultQuality === 'Auto'
          ? parsed.defaultQuality
          : DEFAULT_PREFERENCES.defaultQuality,
      streamingMode:
        typeof parsed.streamingMode === 'boolean'
          ? parsed.streamingMode
          : DEFAULT_PREFERENCES.streamingMode,
      customStreamingUrl:
        typeof parsed.customStreamingUrl === 'string'
          ? parsed.customStreamingUrl
          : fallbackUrl || DEFAULT_PREFERENCES.customStreamingUrl,
    };
    return cachedParsedPrefs;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function getServerPreferencesSnapshot(): UserPreferences {
  return DEFAULT_PREFERENCES;
}

interface FilterSelectOption {
  value: string;
  label: string;
}

interface FilterSelectPillProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  displayLabel: string;
  isActive?: boolean;
  onChange: (value: string) => void;
  options: FilterSelectOption[];
}

function FilterSelectPill({
  id,
  ariaLabel,
  value,
  displayLabel,
  isActive = false,
  onChange,
  options,
}: FilterSelectPillProps) {
  return (
    <div
      className={`relative inline-flex shrink-0 items-center gap-2 rounded-full py-2 pl-4 pr-3.5 text-[13px] font-medium backdrop-blur-xl ring-1 ring-inset shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-all focus-within:ring-2 focus-within:ring-white/60 ${
        isActive
          ? 'bg-white/[0.15] text-white ring-white/35 hover:bg-white/[0.2]'
          : 'bg-white/[0.08] text-white/90 ring-white/15 hover:bg-white/[0.14] hover:text-white hover:ring-white/30'
      }`}
    >
      <span className="whitespace-nowrap">{displayLabel}</span>
      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-white/70" aria-hidden="true" />
      <select
        id={id}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none text-base opacity-0"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-[#141414] text-white">
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function StreamingWorkspace({ initialData }: StreamingWorkspaceProps) {
  const catalogRef = useRef<HTMLElement | null>(null);
  const homeSnapshotRef = useRef<StreamingPagePayload>(initialData);

  const [catalog, setCatalog] = useState<StreamingPagePayload>(initialData);
  const [knownMoviesById, setKnownMoviesById] = useState<Record<string, Movie>>(() => {
    const map: Record<string, Movie> = { [initialData.featured.id]: initialData.featured };
    for (const m of initialData.movies) map[m.id] = m;
    for (const row of initialData.networkRows ?? []) {
      for (const m of row.movies) map[m.id] = m;
    }
    return map;
  });
  const [activeMediaType, setActiveMediaType] = useState<MediaFilter>('ALL');
  const [activeGenre, setActiveGenre] = useState<string>('all');
  const [activeProvider, setActiveProvider] = useState<string>('all');
  const [activeStudio, setActiveStudio] = useState<string>('all');
  const [selectedCompanyBrand, setSelectedCompanyBrand] = useState<Studio | null>(null);
  const [activeNetwork, setActiveNetwork] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('POPULARITY');
  const [activeNav, setActiveNav] = useState<NavSection>('discover');

  const watchlistIds = useSyncExternalStore(
    subscribeWatchlist,
    getWatchlistSnapshot,
    getServerWatchlistSnapshot
  );
  const preferences = useSyncExternalStore(
    subscribePreferences,
    getPreferencesSnapshot,
    getServerPreferencesSnapshot
  );
  const [isUpdatingCatalog, setIsUpdatingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(initialData.page ?? 1);
  const [hasMore, setHasMore] = useState<boolean>(
    initialData.hasMore ?? initialData.movies.length >= 12
  );
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [autoLoadEnabled, setAutoLoadEnabled] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const catalogRequestEpochRef = useRef(0);
  const isLoadingMoreRef = useRef(false);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [detailHistory, setDetailHistory] = useState<Movie[]>([]);
  const [playingTarget, setPlayingTarget] = useState<{
    movie: Movie;
    episode?: Episode | null;
    trailer?: VideoAsset | null;
    returnMovie?: Movie | null;
    returnHistory?: Movie[];
  } | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [latestTrace, setLatestTrace] = useState<GraphQLTrace | null>(null);
  const [failedHeaderLogos, setFailedHeaderLogos] = useState<Record<string, boolean>>({});

  const handleToggleWatchlist = useCallback(
    (movieId: string) => {
      const next = watchlistIds.includes(movieId)
        ? watchlistIds.filter((id) => id !== movieId)
        : [...watchlistIds, movieId];
      try {
        window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new Event(WATCHLIST_EVENT));
      } catch {
        // Ignore storage errors
      }
    },
    [watchlistIds]
  );

  const handleClearWatchlist = useCallback(() => {
    try {
      window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify([]));
      window.dispatchEvent(new Event(WATCHLIST_EVENT));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleUpdatePreferences = useCallback((next: UserPreferences) => {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(PREFS_EVENT));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleRecordTrace = useCallback((trace: GraphQLTrace) => {
    setLatestTrace(trace);
  }, []);

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
        return;
      }
      if (
        e.key === '/' &&
        !isSearchOpen &&
        !isSettingsOpen &&
        !selectedMovie &&
        !playingTarget &&
        !isInspectorOpen
      ) {
        const activeTag = document.activeElement?.tagName.toLowerCase();
        if (activeTag !== 'input' && activeTag !== 'textarea' && activeTag !== 'select') {
          e.preventDefault();
          setIsSearchOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [isSearchOpen, isSettingsOpen, selectedMovie, playingTarget, isInspectorOpen]);

  const registerKnownMovies = useCallback((movies: Movie[]) => {
    if (movies.length === 0) return;
    setKnownMoviesById((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const m of movies) {
        if (!next[m.id]) {
          next[m.id] = m;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  // Warm Movies & Series pages in background right after initial paint for 0ms tab switches
  useEffect(() => {
    const timer = window.setTimeout(() => {
      prefetchCatalogSlice({
        mediaType: 'MOVIE',
        genre: 'all',
        provider: 'all',
        studio: 'all',
        network: 'all',
        sortBy: 'POPULARITY',
        page: 1,
      });
      prefetchCatalogSlice({
        mediaType: 'SERIES',
        genre: 'all',
        provider: 'all',
        studio: 'all',
        network: 'all',
        sortBy: 'POPULARITY',
        page: 1,
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, []);

  const handlePrefetchSection = useCallback((section: NavSection) => {
    if (section === 'movies') {
      prefetchCatalogSlice({
        mediaType: 'MOVIE',
        genre: 'all',
        provider: 'all',
        studio: 'all',
        network: 'all',
        sortBy: 'POPULARITY',
        page: 1,
      });
    } else if (section === 'series') {
      prefetchCatalogSlice({
        mediaType: 'SERIES',
        genre: 'all',
        provider: 'all',
        studio: 'all',
        network: 'all',
        sortBy: 'POPULARITY',
        page: 1,
      });
    } else if (section === 'popular') {
      prefetchCatalogSlice({
        mediaType: 'ALL',
        genre: 'all',
        provider: 'all',
        studio: 'all',
        network: 'all',
        sortBy: 'POPULARITY',
        page: 1,
      });
    }
  }, []);

  const fetchCatalogViaGraphQL = useCallback(
    async (params: {
      mediaType: MediaFilter;
      genre: string;
      provider: string;
      studio: string;
      network: string;
      sortBy: SortOption;
    }) => {
      catalogRequestEpochRef.current += 1;
      const requestEpoch = catalogRequestEpochRef.current;
      isLoadingMoreRef.current = false;
      setIsLoadingMore(false);
      setAutoLoadEnabled(false);
      setLoadMoreError(null);
      setCurrentPage(1);
      setCatalogError(null);

      const sliceParams = { ...params, page: 1 };
      const cached = getCachedCatalogSlice(sliceParams);
      if (cached) {
        setCatalog((prev) => ({
          ...prev,
          movies: cached.movies,
          totalCount: cached.totalCount,
          page: cached.page ?? 1,
          totalPages: cached.totalPages ?? 1,
          hasMore: cached.hasMore ?? false,
          genres: cached.genres?.length ? cached.genres : prev.genres,
          availableProviders: cached.availableProviders?.length
            ? cached.availableProviders
            : prev.availableProviders,
          dataSource: cached.dataSource,
          resolvedInMs: cached.resolvedInMs,
        }));
        setCurrentPage(cached.page ?? 1);
        setHasMore(Boolean(cached.hasMore));
        setIsUpdatingCatalog(false);
        registerKnownMovies(cached.movies);
        return;
      }

      setIsUpdatingCatalog(true);
      try {
        const { payload, trace } = await fetchCatalogSliceCached(
          sliceParams,
          'GetStreamingCatalogFiltered'
        );
        if (requestEpoch !== catalogRequestEpochRef.current) return;
        setCatalog((prev) => ({
          ...prev,
          movies: payload.movies,
          totalCount: payload.totalCount,
          page: payload.page ?? 1,
          totalPages: payload.totalPages ?? 1,
          hasMore: payload.hasMore ?? false,
          genres: payload.genres?.length ? payload.genres : prev.genres,
          availableProviders: payload.availableProviders?.length
            ? payload.availableProviders
            : prev.availableProviders,
          dataSource: payload.dataSource,
          resolvedInMs: payload.resolvedInMs,
        }));
        setCurrentPage(payload.page ?? 1);
        setHasMore(Boolean(payload.hasMore));
        registerKnownMovies(payload.movies);
        if (trace) setLatestTrace(trace);
      } catch (err) {
        if (requestEpoch !== catalogRequestEpochRef.current) return;
        setCatalogError(
          err instanceof Error ? err.message : 'Unable to refresh catalog via GraphQL.'
        );
      } finally {
        if (requestEpoch === catalogRequestEpochRef.current) {
          setIsUpdatingCatalog(false);
        }
      }
    },
    [registerKnownMovies]
  );

  const handleLoadMore = useCallback(
    async (enableAutoAfter = false) => {
      if (isLoadingMoreRef.current || isUpdatingCatalog || !hasMore || activeNav === 'watchlist') {
        return;
      }

      const requestEpoch = catalogRequestEpochRef.current;
      const nextPage = currentPage + 1;
      isLoadingMoreRef.current = true;
      setIsLoadingMore(true);
      setLoadMoreError(null);

      try {
        const { data, trace } = await runGraphQLRequest<{
          streamingPage: Pick<
            StreamingPagePayload,
            'movies' | 'page' | 'totalPages' | 'hasMore' | 'totalCount' | 'dataSource' | 'resolvedInMs'
          >;
        }>(
          CLIENT_CATALOG_APPEND_QUERY,
          {
            region: 'ALL',
            mediaType: activeMediaType,
            genre: activeGenre === 'all' ? null : activeGenre,
            provider: activeProvider === 'all' ? null : activeProvider,
            studio: activeStudio === 'all' ? null : activeStudio,
            network: activeNetwork === 'all' ? null : activeNetwork,
            sortBy,
            page: nextPage,
          },
          'GetStreamingCatalogPage'
        );

        if (requestEpoch !== catalogRequestEpochRef.current) return;

        const incoming = data.streamingPage.movies ?? [];
        registerKnownMovies(incoming);
        setCatalog((prev) => {
          const existingIds = new Set(prev.movies.map((m) => m.id));
          const uniqueIncoming = incoming.filter((m) => !existingIds.has(m.id));
          return {
            ...prev,
            movies: [...prev.movies, ...uniqueIncoming],
            totalCount: data.streamingPage.totalCount ?? prev.totalCount,
            page: data.streamingPage.page ?? nextPage,
            totalPages: data.streamingPage.totalPages ?? prev.totalPages,
            hasMore: data.streamingPage.hasMore ?? false,
            resolvedInMs: data.streamingPage.resolvedInMs,
          };
        });
        setCurrentPage(data.streamingPage.page ?? nextPage);
        setHasMore(Boolean(data.streamingPage.hasMore) && incoming.length > 0);
        if (enableAutoAfter) {
          setAutoLoadEnabled(true);
        }
        setLatestTrace(trace);
      } catch (err) {
        if (requestEpoch !== catalogRequestEpochRef.current) return;
        setLoadMoreError(err instanceof Error ? err.message : 'Unable to load more titles.');
      } finally {
        if (requestEpoch === catalogRequestEpochRef.current) {
          isLoadingMoreRef.current = false;
          setIsLoadingMore(false);
        }
      }
    },
    [
      isUpdatingCatalog,
      hasMore,
      activeNav,
      currentPage,
      activeMediaType,
      activeGenre,
      activeProvider,
      activeStudio,
      activeNetwork,
      sortBy,
      registerKnownMovies,
    ]
  );

  const handleGenreChange = (nextGenre: string) => {
    const enteringGrid = activeNav === 'watchlist' || activeNav === 'discover';
    setActiveGenre(nextGenre);
    if (enteringGrid) setActiveNav('popular');
    void fetchCatalogViaGraphQL({
      mediaType: activeMediaType,
      genre: nextGenre,
      provider: activeProvider,
      studio: activeStudio,
      network: activeNetwork,
      sortBy,
    });
    if (enteringGrid) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  };

  const handleProviderChange = (nextProvider: string) => {
    const enteringGrid = activeNav === 'watchlist' || activeNav === 'discover';
    setActiveProvider(nextProvider);
    setActiveNetwork('all');
    if (enteringGrid) setActiveNav('popular');
    void fetchCatalogViaGraphQL({
      mediaType: activeMediaType,
      genre: activeGenre,
      provider: nextProvider,
      studio: activeStudio,
      network: 'all',
      sortBy,
    });
    if (enteringGrid) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  };

  const handleStudioChange = (nextStudio: string) => {
    const enteringGrid = activeNav === 'watchlist' || activeNav === 'discover';
    setSelectedCompanyBrand((prev) => (prev?.slug === nextStudio ? prev : null));
    setActiveStudio(nextStudio);
    setActiveNetwork('all');
    setActiveMediaType('ALL');
    setActiveGenre('all');
    setActiveProvider('all');
    setSortBy('POPULARITY');
    if (enteringGrid) setActiveNav('popular');
    void fetchCatalogViaGraphQL({
      mediaType: 'ALL',
      genre: 'all',
      provider: 'all',
      studio: nextStudio,
      network: 'all',
      sortBy: 'POPULARITY',
    });
    if (nextStudio !== 'all') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  };

  const handleNetworkChange = (nextNetwork: string) => {
    const enteringGrid = activeNav === 'watchlist' || activeNav === 'discover';
    setActiveNetwork(nextNetwork);
    setActiveStudio('all');
    setSelectedCompanyBrand(null);
    setActiveMediaType('ALL');
    setActiveGenre('all');
    setActiveProvider('all');
    setSortBy('POPULARITY');
    if (nextNetwork !== 'all' || enteringGrid) {
      setActiveNav('popular');
    }
    void fetchCatalogViaGraphQL({
      mediaType: 'ALL',
      genre: 'all',
      provider: 'all',
      studio: 'all',
      network: nextNetwork,
      sortBy: 'POPULARITY',
    });
    if (nextNetwork !== 'all') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  };

  const handleMediaTypeFilterChange = (nextMediaType: MediaFilter) => {
    setActiveMediaType(nextMediaType);
    void fetchCatalogViaGraphQL({
      mediaType: nextMediaType,
      genre: activeGenre,
      provider: activeProvider,
      studio: activeStudio,
      network: activeNetwork,
      sortBy,
    });
  };

  const handleSortChange = (nextSort: SortOption) => {
    const enteringGrid = activeNav === 'discover';
    setSortBy(nextSort);
    if (enteringGrid) setActiveNav('popular');
    void fetchCatalogViaGraphQL({
      mediaType: activeMediaType,
      genre: activeGenre,
      provider: activeProvider,
      studio: activeStudio,
      network: activeNetwork,
      sortBy: nextSort,
    });
    if (enteringGrid) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  };

  const handleNavigate = (section: NavSection) => {
    setActiveNav(section);

    setSelectedCompanyBrand(null);
    if (section === 'discover') {
      catalogRequestEpochRef.current += 1;
      isLoadingMoreRef.current = false;
      setIsLoadingMore(false);
      setIsUpdatingCatalog(false);
      setAutoLoadEnabled(false);
      setLoadMoreError(null);
      setCatalogError(null);
      setActiveMediaType('ALL');
      setActiveGenre('all');
      setActiveProvider('all');
      setActiveStudio('all');
      setActiveNetwork('all');
      setSortBy('POPULARITY');
      setCatalog(homeSnapshotRef.current);
      setCurrentPage(homeSnapshotRef.current.page ?? 1);
      setHasMore(Boolean(homeSnapshotRef.current.hasMore));
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    if (section === 'series') {
      setActiveMediaType('SERIES');
      setActiveGenre('all');
      setActiveProvider('all');
      setActiveStudio('all');
      setActiveNetwork('all');
      setSortBy('POPULARITY');
      void fetchCatalogViaGraphQL({
        mediaType: 'SERIES',
        genre: 'all',
        provider: 'all',
        studio: 'all',
        network: 'all',
        sortBy: 'POPULARITY',
      });
    } else if (section === 'movies') {
      setActiveMediaType('MOVIE');
      setActiveGenre('all');
      setActiveProvider('all');
      setActiveStudio('all');
      setActiveNetwork('all');
      setSortBy('POPULARITY');
      void fetchCatalogViaGraphQL({
        mediaType: 'MOVIE',
        genre: 'all',
        provider: 'all',
        studio: 'all',
        network: 'all',
        sortBy: 'POPULARITY',
      });
    } else if (section === 'popular') {
      setActiveMediaType('ALL');
      setActiveGenre('all');
      setActiveProvider('all');
      setActiveStudio('all');
      setActiveNetwork('all');
      setSortBy('POPULARITY');
      void fetchCatalogViaGraphQL({
        mediaType: 'ALL',
        genre: 'all',
        provider: 'all',
        studio: 'all',
        network: 'all',
        sortBy: 'POPULARITY',
      });
    } else if (section === 'watchlist') {
      catalogRequestEpochRef.current += 1;
      isLoadingMoreRef.current = false;
      setIsLoadingMore(false);
      setIsUpdatingCatalog(false);
      setAutoLoadEnabled(false);
      setLoadMoreError(null);
      setActiveMediaType('ALL');
      setActiveGenre('all');
      setActiveProvider('all');
      setActiveStudio('all');
      setActiveNetwork('all');
    }

    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleSelectMovieById = useCallback(
    async (movieId: string, seedMovie?: Movie) => {
      if (selectedMovie && selectedMovie.id === movieId) return;

      const pushCurrentToHistory = () => {
        if (selectedMovie) {
          setDetailHistory((prev) => [...prev, selectedMovie]);
        }
      };

      const cached = getCachedMovieDetail(movieId);
      if (cached) {
        pushCurrentToHistory();
        setSelectedMovie(cached);
        return;
      }
      const match =
        catalog.movies.find((m) => m.id === movieId) ||
        (catalog.featured.id === movieId ? catalog.featured : null) ||
        initialData.movies.find((m) => m.id === movieId);
      if (match) {
        pushCurrentToHistory();
        setSelectedMovie(match);
        return;
      }
      if (seedMovie) {
        pushCurrentToHistory();
        setSelectedMovie(seedMovie);
        return;
      }
      try {
        const { movie, trace } = await fetchMovieDetailCached(movieId, 'GetMovieDetail');
        if (movie) {
          if (trace) setLatestTrace(trace);
          pushCurrentToHistory();
          setSelectedMovie(movie);
        }
      } catch {
        // Ignore transient lookup error
      }
    },
    [selectedMovie, catalog.movies, catalog.featured, initialData.movies]
  );

  const handleDetailBack = useCallback(() => {
    if (detailHistory.length === 0) return;
    const previousMovie = detailHistory[detailHistory.length - 1];
    setDetailHistory((prev) => prev.slice(0, -1));
    setSelectedMovie(getCachedMovieDetail(previousMovie.id) ?? previousMovie);
  }, [detailHistory]);

  const watchlistSet = useMemo(() => new Set(watchlistIds), [watchlistIds]);

  const displayedMovies = useMemo(() => {
    if (activeNav === 'watchlist') {
      return watchlistIds
        .map((id) => knownMoviesById[id])
        .filter((m): m is Movie => Boolean(m));
    }
    return catalog.movies;
  }, [activeNav, catalog.movies, knownMoviesById, watchlistIds]);

  const isFilteredGrid =
    activeNav === 'watchlist' ||
    activeNav === 'series' ||
    activeNav === 'movies' ||
    activeNav === 'popular' ||
    activeGenre !== 'all' ||
    activeProvider !== 'all' ||
    activeStudio !== 'all' ||
    activeNetwork !== 'all' ||
    sortBy !== 'POPULARITY';

  useEffect(() => {
    if (
      !isFilteredGrid ||
      activeNav === 'watchlist' ||
      !autoLoadEnabled ||
      !hasMore ||
      isLoadingMore ||
      isUpdatingCatalog ||
      Boolean(loadMoreError)
    ) {
      return;
    }

    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void handleLoadMore(false);
        }
      },
      { rootMargin: '500px 0px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    isFilteredGrid,
    activeNav,
    autoLoadEnabled,
    hasMore,
    isLoadingMore,
    isUpdatingCatalog,
    loadMoreError,
    handleLoadMore,
  ]);

  // Home rows (combining Movies + TV Series with global streaming providers)
  const trendingMovies = useMemo(() => catalog.movies.slice(0, 12), [catalog.movies]);
  const topTenSeriesRow = useMemo(
    () =>
      [...catalog.movies]
        .filter((m) => m.mediaType === 'SERIES')
        .sort((a, b) => b.voteAverage - a.voteAverage)
        .slice(0, 10),
    [catalog.movies]
  );
  const popularMoviesRow = useMemo(
    () => catalog.movies.filter((m) => m.mediaType === 'MOVIE').slice(0, 12),
    [catalog.movies]
  );
  const topTenMovies = useMemo(
    () =>
      [...catalog.movies]
        .filter((m) => m.mediaType === 'MOVIE')
        .sort((a, b) => b.voteAverage - a.voteAverage)
        .slice(0, 10),
    [catalog.movies]
  );
  const newReleasesRow = useMemo(
    () =>
      [...catalog.movies]
        .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))
        .slice(0, 12),
    [catalog.movies]
  );
  const networkShowcaseRows = useMemo(
    () => catalog.networkRows ?? [],
    [catalog.networkRows]
  );

  const myListRow = useMemo(
    () => catalog.movies.filter((m) => watchlistSet.has(m.id)),
    [catalog.movies, watchlistSet]
  );

  const studiosList: Studio[] = useMemo(() => catalog.studios ?? [], [catalog.studios]);
  const networksList: Network[] = useMemo(() => catalog.networks ?? [], [catalog.networks]);
  const selectedStudioObj = useMemo(
    () =>
      studiosList.find((s) => s.slug === activeStudio) ??
      (selectedCompanyBrand && selectedCompanyBrand.slug === activeStudio
        ? selectedCompanyBrand
        : null),
    [studiosList, activeStudio, selectedCompanyBrand]
  );
  const selectedNetworkObj = useMemo(
    () => networksList.find((n) => n.slug === activeNetwork) ?? null,
    [networksList, activeNetwork]
  );

  const resolveCompanyTarget = useCallback(
    (company: ProductionCompany): { studioSlug: string; customBrand: Studio | null } => {
      const aliasMap: Record<number, string> = {
        9993: 'dc-studios',
        429: 'dc-studios',
        128064: 'dc-studios',
        6125: 'walt-disney',
        2: 'walt-disney',
        5: 'sony-pictures',
        34: 'sony-pictures',
        27: 'dreamworks',
        521: 'dreamworks',
      };
      const normalizedName = company.name.trim().toLowerCase();
      const matched =
        studiosList.find(
          (s) =>
            s.slug === aliasMap[company.id] ||
            s.id === company.id ||
            s.name.toLowerCase() === normalizedName
        ) ?? null;

      if (matched) {
        return { studioSlug: matched.slug, customBrand: null };
      }

      const customSlug = `company-${company.id}`;
      return {
        studioSlug: customSlug,
        customBrand: {
          id: company.id,
          slug: customSlug,
          name: company.name,
          logoUrl: company.logoUrl,
          accentColor: '#FFFFFF',
          invertLogo: true,
        },
      };
    },
    [studiosList]
  );

  const handlePrefetchProductionCompany = useCallback(
    (company: ProductionCompany) => {
      const target = resolveCompanyTarget(company);
      prefetchCatalogSlice({
        mediaType: 'ALL',
        genre: 'all',
        provider: 'all',
        studio: target.studioSlug,
        network: 'all',
        sortBy: 'POPULARITY',
        page: 1,
      });
    },
    [resolveCompanyTarget]
  );

  const handleSelectProductionCompany = useCallback(
    (company: ProductionCompany) => {
      const target = resolveCompanyTarget(company);
      const enteringGrid = activeNav === 'watchlist' || activeNav === 'discover';
      setSelectedMovie(null);
      setDetailHistory([]);
      setSelectedCompanyBrand(target.customBrand);
      setActiveStudio(target.studioSlug);
      setActiveNetwork('all');
      setActiveMediaType('ALL');
      setActiveGenre('all');
      setActiveProvider('all');
      setSortBy('POPULARITY');
      if (enteringGrid) setActiveNav('popular');
      void fetchCatalogViaGraphQL({
        mediaType: 'ALL',
        genre: 'all',
        provider: 'all',
        studio: target.studioSlug,
        network: 'all',
        sortBy: 'POPULARITY',
      });
      window.scrollTo({ top: 0, behavior: 'instant' });
    },
    [activeNav, fetchCatalogViaGraphQL, resolveCompanyTarget]
  );

  const unifiedServiceOptions = useMemo(() => {
    const canonicalize = (raw: string): { value: string; label: string } | null => {
      const lower = raw.trim().toLowerCase();
      if (!lower) return null;
      if (lower.startsWith('netflix')) return { value: 'netflix', label: 'Netflix' };
      if (lower.startsWith('apple tv')) {
        return { value: 'apple tv+', label: 'Apple TV+' };
      }
      if (lower.startsWith('amazon prime video') || lower.startsWith('prime video')) {
        return { value: 'prime video', label: 'Prime Video' };
      }
      if (lower.startsWith('disney+') || lower.startsWith('disney plus')) {
        return { value: 'disney+', label: 'Disney+' };
      }
      if (lower === 'max' || lower.startsWith('hbo') || lower === 'hbo / max') {
        return { value: 'max', label: 'HBO / Max' };
      }
      if (lower.startsWith('hulu')) return { value: 'hulu', label: 'Hulu' };
      if (lower.startsWith('paramount+') || lower.startsWith('paramount plus')) {
        return { value: 'paramount+', label: 'Paramount+' };
      }
      if (lower.startsWith('peacock')) return { value: 'peacock', label: 'Peacock' };
      if (lower.startsWith('crunchyroll')) return { value: 'crunchyroll', label: 'Crunchyroll' };
      if (lower === 'fx') return { value: 'fx', label: 'FX' };
      if (lower.startsWith('amc')) return { value: 'amc', label: 'AMC' };
      if (lower.startsWith('showtime')) return { value: 'showtime', label: 'Showtime' };
      if (lower === 'mubi') return { value: 'mubi', label: 'MUBI' };
      if (lower === 'criterion channel') {
        return { value: 'criterion channel', label: 'Criterion Channel' };
      }
      return { value: lower, label: raw.trim() };
    };

    const map = new Map<string, string>();
    for (const p of catalog.availableProviders) {
      const c = canonicalize(p);
      if (c && !map.has(c.value)) map.set(c.value, c.label);
    }
    for (const n of networksList) {
      const c = canonicalize(n.name);
      if (c && !map.has(c.value)) map.set(c.value, c.label);
    }

    return Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [catalog.availableProviders, networksList]);

  const activeUnifiedServiceValue = useMemo(() => {
    if (activeProvider !== 'all') return activeProvider;
    if (activeNetwork === 'all') return 'all';
    const slugMap: Record<string, string> = {
      netflix: 'netflix',
      'apple-tv-plus': 'apple tv+',
      hbo: 'max',
      'disney-plus': 'disney+',
      'prime-video': 'prime video',
      hulu: 'hulu',
      'paramount-plus': 'paramount+',
      peacock: 'peacock',
      fx: 'fx',
      amc: 'amc',
      showtime: 'showtime',
      crunchyroll: 'crunchyroll',
    };
    return slugMap[activeNetwork] ?? 'all';
  }, [activeNetwork, activeProvider]);

  const activeServiceLabel =
    activeUnifiedServiceValue !== 'all'
      ? unifiedServiceOptions.find((opt) => opt.value === activeUnifiedServiceValue)?.label ??
        selectedNetworkObj?.name ??
        null
      : null;

  const selectedServiceNetworkObj = useMemo(() => {
    if (activeUnifiedServiceValue === 'all') return null;
    const serviceToSlug: Record<string, string> = {
      netflix: 'netflix',
      'apple tv+': 'apple-tv-plus',
      max: 'hbo',
      'disney+': 'disney-plus',
      'prime video': 'prime-video',
      hulu: 'hulu',
      'paramount+': 'paramount-plus',
      peacock: 'peacock',
      fx: 'fx',
      amc: 'amc',
      showtime: 'showtime',
      crunchyroll: 'crunchyroll',
    };
    const matchedSlug = serviceToSlug[activeUnifiedServiceValue];
    if (!matchedSlug) return null;
    return networksList.find((n) => n.slug === matchedSlug) ?? null;
  }, [activeUnifiedServiceValue, networksList]);

  const headerBrandObj: Studio | Network | null =
    activeNav === 'watchlist'
      ? null
      : selectedStudioObj ?? selectedNetworkObj ?? selectedServiceNetworkObj;

  const headerBrandLogoKey = headerBrandObj
    ? `${headerBrandObj.id}-${headerBrandObj.slug}`
    : '';
  const showHeaderBrandLogo = Boolean(
    headerBrandObj?.logoUrl && !failedHeaderLogos[headerBrandLogoKey]
  );

  const gridHeading =
    activeNav === 'watchlist'
      ? 'My List'
      : selectedStudioObj
      ? selectedStudioObj.name
      : selectedNetworkObj
      ? selectedNetworkObj.name
      : activeNav === 'series'
      ? 'TV Series'
      : activeNav === 'movies'
      ? 'Movies'
      : activeServiceLabel
      ? activeServiceLabel
      : 'New & Popular';

  return (
    <div className="min-h-screen bg-[#141414] text-white">
      <TopNav
        activeSection={activeNav}
        onNavigate={handleNavigate}
        onPrefetchSection={handlePrefetchSection}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        isSettingsOpen={isSettingsOpen}
      />

      <main>
        {!isFilteredGrid && (
          <motion.div
            initial={{ opacity: 0.94 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
          >
            <HeroSpotlight
              movies={
                catalog.movies.length > 0
                  ? [
                      catalog.featured,
                      ...catalog.movies.filter((m) => m.id !== catalog.featured.id),
                    ].slice(0, 5)
                  : [catalog.featured]
              }
              isPaused={Boolean(
                selectedMovie ||
                  playingTarget ||
                  isSearchOpen ||
                  isSettingsOpen ||
                  isInspectorOpen ||
                  !preferences.autoplayHero
              )}
              onWatch={(movie) => setPlayingTarget({ movie })}
              onInspect={(movie) => setSelectedMovie(movie)}
            />
          </motion.div>
        )}

        {/* Overlapping Content Rows / Filtered Grid */}
        <section
          ref={catalogRef}
          id="catalog-section"
          className={`relative z-20 mx-auto max-w-[1800px] pb-3 md:pb-5 ${
            isFilteredGrid ? 'pt-20 sm:pt-24 md:pt-28' : '-mt-10 md:-mt-12'
          }`}
        >
          {catalogError && (
            <div className="mx-4 mb-6 rounded border border-[#E50914]/50 bg-[#E50914]/15 px-4 py-3 text-sm text-white sm:mx-7 md:mx-10 lg:mx-12 xl:mx-14 2xl:mx-16">
              {catalogError}
            </div>
          )}

          {/* Mode A: Clean Home Rows (Movies + TV Series, Zero Region Labels) */}
          {!isFilteredGrid ? (
            <div
              className={`flex flex-col gap-8 transition-opacity duration-200 md:gap-10 xl:gap-11 ${
                isUpdatingCatalog ? 'opacity-60' : 'opacity-100'
              }`}
            >
              <MovieRow
                title="Trending Now"
                movies={trendingMovies}
                variant="landscape"
                watchlistSet={watchlistSet}
                onSelectMovie={(m) => setSelectedMovie(m)}
                onPlayMovie={(m) => setPlayingTarget({ movie: m })}
                onToggleWatchlist={handleToggleWatchlist}
                onExploreAll={() => handleNavigate('popular')}
              />

              {studiosList.length > 0 && (
                <StudioRow
                  title="Studios"
                  studios={studiosList}
                  activeStudioSlug={activeStudio}
                  onSelectStudio={(studio) => handleStudioChange(studio.slug)}
                  onPrefetchStudio={(studio) =>
                    prefetchCatalogSlice({
                      mediaType: 'ALL',
                      genre: 'all',
                      provider: 'all',
                      studio: studio.slug,
                      network: 'all',
                      sortBy: 'POPULARITY',
                      page: 1,
                    })
                  }
                />
              )}

              {topTenMovies.length > 0 && (
                <MovieRow
                  title="Top 10 Movies"
                  movies={topTenMovies}
                  ranked
                  watchlistSet={watchlistSet}
                  onSelectMovie={(m) => setSelectedMovie(m)}
                  onPlayMovie={(m) => setPlayingTarget({ movie: m })}
                  onToggleWatchlist={handleToggleWatchlist}
                  onExploreAll={() => handleNavigate('movies')}
                />
              )}

              {networksList.length > 0 && (
                <StudioRow
                  title="Networks"
                  studios={networksList}
                  activeStudioSlug={activeNetwork}
                  onSelectStudio={(network) => handleNetworkChange(network.slug)}
                  onPrefetchStudio={(network) =>
                    prefetchCatalogSlice({
                      mediaType: 'ALL',
                      genre: 'all',
                      provider: 'all',
                      studio: 'all',
                      network: network.slug,
                      sortBy: 'POPULARITY',
                      page: 1,
                    })
                  }
                />
              )}

              {myListRow.length > 0 && (
                <MovieRow
                  title="My List"
                  movies={myListRow}
                  variant="landscape"
                  watchlistSet={watchlistSet}
                  onSelectMovie={(m) => setSelectedMovie(m)}
                  onPlayMovie={(m) => setPlayingTarget({ movie: m })}
                  onToggleWatchlist={handleToggleWatchlist}
                  onExploreAll={() => handleNavigate('watchlist')}
                />
              )}

              {topTenSeriesRow.length > 0 && (
                <MovieRow
                  title="Top 10 TV Series"
                  movies={topTenSeriesRow}
                  ranked
                  watchlistSet={watchlistSet}
                  onSelectMovie={(m) => setSelectedMovie(m)}
                  onPlayMovie={(m) => setPlayingTarget({ movie: m })}
                  onToggleWatchlist={handleToggleWatchlist}
                  onExploreAll={() => handleNavigate('series')}
                />
              )}

              {popularMoviesRow.length > 0 && (
                <MovieRow
                  title="Popular Movies"
                  movies={popularMoviesRow}
                  variant="poster"
                  watchlistSet={watchlistSet}
                  onSelectMovie={(m) => setSelectedMovie(m)}
                  onPlayMovie={(m) => setPlayingTarget({ movie: m })}
                  onToggleWatchlist={handleToggleWatchlist}
                  onExploreAll={() => handleNavigate('movies')}
                />
              )}

              <MovieRow
                title="New & Notable Releases"
                movies={newReleasesRow}
                variant="landscape"
                watchlistSet={watchlistSet}
                onSelectMovie={(m) => setSelectedMovie(m)}
                onPlayMovie={(m) => setPlayingTarget({ movie: m })}
                onToggleWatchlist={handleToggleWatchlist}
                onExploreAll={() => handleSortChange('RELEASE_YEAR')}
              />

              {networkShowcaseRows.map((row) => (
                <MovieRow
                  key={row.slug}
                  title={row.name}
                  movies={row.movies}
                  variant="poster"
                  watchlistSet={watchlistSet}
                  onSelectMovie={(m) => setSelectedMovie(m)}
                  onPlayMovie={(m) => setPlayingTarget({ movie: m })}
                  onToggleWatchlist={handleToggleWatchlist}
                  onExploreAll={() => {
                    if (row.slug === 'critically-acclaimed') {
                      handleSortChange('RATING');
                    } else if (SHOWCASE_GENRE_MAP[row.slug]) {
                      handleGenreChange(SHOWCASE_GENRE_MAP[row.slug]);
                    } else {
                      handleNavigate('popular');
                    }
                  }}
                />
              ))}
            </div>
          ) : (
            /* Mode B: Filtered Grid (TV Series / Movies / New & Popular / My List) */
            <motion.div
              key={activeNav}
              initial={{ opacity: 0.88, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="px-4 sm:px-7 md:px-10 lg:px-12 xl:px-14 2xl:px-16"
            >
              <div className="mb-7 sm:mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:flex-wrap sm:items-center">
                {headerBrandObj && showHeaderBrandLogo ? (
                  <h2 className="relative flex items-center gap-3.5">
                    <span className="sr-only">{headerBrandObj.name}</span>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-x-4 -inset-y-2 rounded-full opacity-30 blur-xl"
                      style={{
                        background: `radial-gradient(ellipse at 35% 50%, ${headerBrandObj.accentColor}66 0%, transparent 72%)`,
                      }}
                    />
                    <Image
                      key={headerBrandLogoKey}
                      src={headerBrandObj.logoUrl!}
                      alt={headerBrandObj.name}
                      width={220}
                      height={68}
                      priority
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedHeaderLogos((prev) => ({
                          ...prev,
                          [headerBrandLogoKey]: true,
                        }))
                      }
                      className={`relative z-10 h-9 w-auto max-w-[175px] object-contain object-left sm:h-11 sm:max-w-[220px] ${
                        headerBrandObj.invertLogo
                          ? 'brightness-0 invert drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)]'
                          : 'drop-shadow-[0_4px_14px_rgba(0,0,0,0.65)]'
                      }`}
                    />
                    {(activeNav === 'movies' || activeNav === 'series') && (
                      <span className="relative z-10 border-l border-white/20 pl-3.5 font-display text-lg font-semibold tracking-tight text-white/80 sm:text-xl">
                        {activeNav === 'movies' ? 'Movies' : 'TV Series'}
                      </span>
                    )}
                  </h2>
                ) : (
                  <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    {gridHeading}
                  </h2>
                )}

                {activeNav !== 'watchlist' && (
                  <div className="flex w-full flex-wrap items-center justify-start gap-2 sm:ml-auto sm:w-auto sm:justify-end sm:gap-2.5">
                    {activeNav === 'popular' && (
                      <FilterSelectPill
                        ariaLabel="Format"
                        value={activeMediaType}
                        displayLabel={
                          activeMediaType === 'MOVIE'
                            ? 'Movies'
                            : activeMediaType === 'SERIES'
                              ? 'TV Series'
                              : 'Movies & Series'
                        }
                        isActive={activeMediaType !== 'ALL'}
                        onChange={(value) => handleMediaTypeFilterChange(value as MediaFilter)}
                        options={[
                          { value: 'ALL', label: 'Movies & Series' },
                          { value: 'MOVIE', label: 'Movies' },
                          { value: 'SERIES', label: 'TV Series' },
                        ]}
                      />
                    )}

                    <label htmlFor="catalog-genre-select" className="sr-only">
                      Genres
                    </label>
                    <FilterSelectPill
                      id="catalog-genre-select"
                      value={activeGenre}
                      displayLabel={
                        catalog.genres.find((g) => g.slug === activeGenre)?.name ?? 'Genres'
                      }
                      isActive={activeGenre !== 'all'}
                      onChange={handleGenreChange}
                      options={[
                        { value: 'all', label: 'Genres' },
                        ...catalog.genres.map((g) => ({ value: g.slug, label: g.name })),
                      ]}
                    />

                    {(studiosList.length > 0 || selectedCompanyBrand) && (
                      <FilterSelectPill
                        ariaLabel="Studio"
                        value={activeStudio}
                        displayLabel={selectedStudioObj?.name ?? 'All Studios'}
                        isActive={activeStudio !== 'all'}
                        onChange={handleStudioChange}
                        options={[
                          { value: 'all', label: 'All Studios' },
                          ...(selectedCompanyBrand &&
                          selectedCompanyBrand.slug === activeStudio &&
                          !studiosList.some((s) => s.slug === selectedCompanyBrand.slug)
                            ? [
                                {
                                  value: selectedCompanyBrand.slug,
                                  label: selectedCompanyBrand.name,
                                },
                              ]
                            : []),
                          ...studiosList.map((s) => ({ value: s.slug, label: s.name })),
                        ]}
                      />
                    )}

                    <FilterSelectPill
                      ariaLabel="Streaming Services & Networks"
                      value={activeUnifiedServiceValue}
                      displayLabel={
                        activeUnifiedServiceValue !== 'all'
                          ? unifiedServiceOptions.find(
                              (opt) => opt.value === activeUnifiedServiceValue
                            )?.label ??
                            selectedNetworkObj?.name ??
                            'All Services'
                          : 'All Services'
                      }
                      isActive={activeUnifiedServiceValue !== 'all'}
                      onChange={handleProviderChange}
                      options={[
                        { value: 'all', label: 'All Services' },
                        ...unifiedServiceOptions,
                      ]}
                    />

                    <FilterSelectPill
                      ariaLabel="Sort catalog"
                      value={sortBy}
                      displayLabel={
                        sortBy === 'RATING'
                          ? 'Top Rated'
                          : sortBy === 'RELEASE_YEAR'
                            ? 'Year Released'
                            : 'Suggestions For You'
                      }
                      isActive={sortBy !== 'POPULARITY'}
                      onChange={(value) => handleSortChange(value as SortOption)}
                      options={[
                        { value: 'POPULARITY', label: 'Suggestions For You' },
                        { value: 'RATING', label: 'Top Rated' },
                        { value: 'RELEASE_YEAR', label: 'Year Released' },
                      ]}
                    />
                  </div>
                )}
              </div>

              {isUpdatingCatalog ? (
                <div
                  aria-label="Loading titles"
                  className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3 md:grid-cols-5 md:gap-3.5 lg:grid-cols-6 lg:gap-4 xl:grid-cols-7 2xl:grid-cols-8"
                >
                  {Array.from({ length: 14 }, (_, idx) => (
                    <div
                      key={idx}
                      className="aspect-[2/3] w-full animate-pulse rounded-xl bg-white/[0.06] ring-1 ring-inset ring-white/10"
                    />
                  ))}
                </div>
              ) : displayedMovies.length === 0 ? (
                <div className="my-12 flex flex-col items-center justify-center rounded-lg border border-white/10 bg-[#181818] px-6 py-16 text-center">
                  <Film className="h-8 w-8 text-[#808080]" aria-hidden="true" />
                  <h3 className="mt-4 font-display text-lg font-semibold text-white">
                    {activeNav === 'watchlist'
                      ? 'Your list is empty'
                      : 'No titles match your selection'}
                  </h3>
                  <p className="mt-1.5 max-w-md text-sm text-[#B3B3B3]">
                    {activeNav === 'watchlist'
                      ? 'Add movies or series with the + icon to build your personal queue.'
                      : 'Reset filters to return to the home rows.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleNavigate('discover')}
                    className="mt-5 rounded-full bg-white px-6 py-2.5 text-xs font-semibold text-[#111111] shadow-md transition-all hover:bg-white/90 hover:scale-[1.02] active:scale-[0.98]"
                  >
                    Back to Home Rows
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3 md:grid-cols-5 md:gap-3.5 lg:grid-cols-6 lg:gap-4 xl:grid-cols-7 2xl:grid-cols-8">
                    {displayedMovies.map((movie) => (
                      <MovieCard
                        key={movie.id}
                        movie={movie}
                        variant="poster"
                        isInWatchlist={watchlistSet.has(movie.id)}
                        onSelect={(m) => setSelectedMovie(m)}
                        onQuickPlay={(m) => setPlayingTarget({ movie: m })}
                        onToggleWatchlist={handleToggleWatchlist}
                      />
                    ))}
                  </div>

                  {activeNav !== 'watchlist' && (
                    <div ref={loadMoreSentinelRef} className="mt-7 sm:mt-8 mb-4">
                      {loadMoreError ? (
                        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-5 text-center">
                          <p className="text-xs text-white/70">{loadMoreError}</p>
                          <button
                            type="button"
                            onClick={() => void handleLoadMore(true)}
                            className="inline-flex items-center gap-2 rounded-full bg-white/15 px-5 py-2 text-xs font-semibold text-white ring-1 ring-inset ring-white/25 transition-all hover:bg-white/25"
                          >
                            Retry Load More
                          </button>
                        </div>
                      ) : hasMore ? (
                        !autoLoadEnabled ? (
                          <button
                            type="button"
                            onClick={() => void handleLoadMore(true)}
                            disabled={isLoadingMore || isUpdatingCatalog}
                            className="flex h-12 sm:h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-white/[0.12] px-6 font-display text-sm sm:text-base font-bold tracking-tight text-white backdrop-blur-xl ring-1 ring-inset ring-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_12px_32px_rgba(0,0,0,0.4)] transition-all hover:bg-white/[0.18] hover:ring-white/40 active:scale-[0.99] disabled:cursor-wait disabled:opacity-70"
                          >
                            {isLoadingMore ? (
                              <>
                                <Loader2
                                  className="h-4 w-4 animate-spin text-white/90"
                                  aria-hidden="true"
                                />
                                <span>Loading more...</span>
                              </>
                            ) : (
                              <span>Load More</span>
                            )}
                          </button>
                        ) : (
                          <div className="flex min-h-[56px] items-center justify-center py-4">
                            {isLoadingMore ? (
                              <div className="inline-flex items-center gap-2.5 rounded-full bg-white/[0.08] px-5 py-2.5 text-xs font-medium text-white/85 backdrop-blur-xl ring-1 ring-inset ring-white/15">
                                <Loader2
                                  className="h-4 w-4 animate-spin text-white"
                                  aria-hidden="true"
                                />
                                <span>Loading more titles...</span>
                              </div>
                            ) : (
                              <div className="h-4 w-full" aria-hidden="true" />
                            )}
                          </div>
                        )
                      ) : (
                        currentPage > 1 && (
                          <p className="py-4 text-center text-xs font-medium tracking-wide text-white/40">
                            Showing all {displayedMovies.length} titles
                          </p>
                        )
                      )}
                    </div>
                  )}
                </>
              )}
            </motion.div>
          )}
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-[#141414]">
        <div className="mx-auto flex max-w-[1800px] flex-col justify-between gap-2.5 px-4 pt-3 pb-24 text-xs text-[#8E8E93] sm:flex-row sm:items-center sm:px-7 md:px-10 md:pt-4 md:pb-8 lg:px-12 xl:px-14 2xl:px-16">
          <div className="flex flex-wrap items-center gap-3.5">
            <span className="font-display text-sm font-bold tracking-tight text-[#E50914]">
              KFLOW
            </span>
            <span className="text-white/20" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setIsInspectorOpen(true)}
              className="transition-colors hover:text-white"
            >
              GraphQL API Explorer
            </button>
          </div>
          <p className="text-white/45">
            TMDB metadata & global watch providers ·{' '}
            {catalog.dataSource === 'TMDB_LIVE' ? 'Live TMDB Feed' : 'Curated Catalog'}
          </p>
        </div>
      </footer>

      {/* Interactive Modals */}
      {selectedMovie && (
        <MovieDetailModal
          initialMovie={selectedMovie}
          isInWatchlist={watchlistSet.has(selectedMovie.id)}
          watchlistSet={watchlistSet}
          hasCustomStream={
            preferences.streamingMode &&
            Boolean(
              preferences.customStreamingUrl.trim() &&
                validateStreamingUrl(preferences.customStreamingUrl).valid
            )
          }
          canGoBack={detailHistory.length > 0}
          onBack={handleDetailBack}
          onClose={() => {
            setSelectedMovie(null);
            setDetailHistory([]);
          }}
          onWatch={(m, ep) => {
            const previousMovie = selectedMovie ?? m;
            const previousHistory = detailHistory;
            setSelectedMovie(null);
            setDetailHistory([]);
            setPlayingTarget({
              movie: m,
              episode: ep ?? null,
              trailer: null,
              returnMovie: previousMovie,
              returnHistory: previousHistory,
            });
          }}
          onWatchTrailer={(m, trailer) => {
            const previousMovie = selectedMovie ?? m;
            const previousHistory = detailHistory;
            setSelectedMovie(null);
            setDetailHistory([]);
            setPlayingTarget({
              movie: m,
              episode: null,
              trailer,
              returnMovie: previousMovie,
              returnHistory: previousHistory,
            });
          }}
          onToggleWatchlist={handleToggleWatchlist}
          onSelectMovieById={handleSelectMovieById}
          onSelectProductionCompany={handleSelectProductionCompany}
          onPrefetchProductionCompany={handlePrefetchProductionCompany}
          onTrace={handleRecordTrace}
        />
      )}

      {playingTarget && (
        <CinemaPlayerModal
          movie={playingTarget.movie}
          episode={playingTarget.episode}
          trailer={playingTarget.trailer}
          defaultSubtitles={preferences.defaultSubtitles}
          defaultQuality={preferences.defaultQuality}
          streamingMode={preferences.streamingMode}
          customStreamingUrl={preferences.customStreamingUrl}
          onOpenSettings={() => {
            setPlayingTarget(null);
            setIsSettingsOpen(true);
          }}
          onClose={() => {
            if (playingTarget.returnMovie) {
              setDetailHistory(playingTarget.returnHistory ?? []);
              setSelectedMovie(playingTarget.returnMovie);
            }
            setPlayingTarget(null);
          }}
        />
      )}

      {isSearchOpen && (
        <SearchModal
          initialMovies={catalog.movies}
          watchlistSet={watchlistSet}
          onClose={() => setIsSearchOpen(false)}
          onSelectMovie={(m) => setSelectedMovie(m)}
          onPlayMovie={(m) => setPlayingTarget({ movie: m })}
          onToggleWatchlist={handleToggleWatchlist}
          onTrace={handleRecordTrace}
        />
      )}

      {isSettingsOpen && (
        <SettingsModal
          preferences={preferences}
          watchlistCount={watchlistIds.length}
          onUpdatePreferences={handleUpdatePreferences}
          onClearWatchlist={handleClearWatchlist}
          onOpenExplorer={() => setIsInspectorOpen(true)}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}

      {isInspectorOpen && (
        <GraphQLInspectorDrawer
          latestTrace={latestTrace}
          onClose={() => setIsInspectorOpen(false)}
        />
      )}

      {!selectedMovie &&
        !playingTarget &&
        !isSearchOpen &&
        !isSettingsOpen &&
        !isInspectorOpen && (
          <MobileFloatingNav
            activeSection={activeNav}
            onNavigate={handleNavigate}
            onPrefetchSection={handlePrefetchSection}
            onOpenSearch={() => setIsSearchOpen(true)}
          />
        )}
    </div>
  );
}
