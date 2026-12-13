import type { GraphQLTrace, Movie, MovieCollection, StreamingPagePayload, TvSeason } from './types';

export const CLIENT_STREAMING_PAGE_QUERY = /* GraphQL */ `
  query GetStreamingPage(
    $region: String = "ALL"
    $mediaType: String = "ALL"
    $genre: String
    $provider: String
    $studio: String
    $network: String
    $search: String
    $sortBy: String = "POPULARITY"
    $page: Int = 1
  ) {
    streamingPage(
      region: $region
      mediaType: $mediaType
      genre: $genre
      provider: $provider
      studio: $studio
      network: $network
      search: $search
      sortBy: $sortBy
      page: $page
    ) {
      region
      dataSource
      resolvedInMs
      totalCount
      page
      totalPages
      hasMore
      availableProviders
      studios {
        id
        slug
        name
        logoUrl
        accentColor
        invertLogo
      }
      networks {
        id
        slug
        name
        logoUrl
        accentColor
        invertLogo
      }
      genres {
        id
        name
        slug
        count
      }
      featured {
        id
        tmdbId
        mediaType
        seasonsCount
        episodesCount
        seasons {
          id
          seasonNumber
          name
          episodeCount
          airDate
          overview
        }
        initialSeason {
          id
          seasonNumber
          name
          overview
          airDate
          episodes {
            id
            episodeNumber
            seasonNumber
            name
            overview
            airDate
            runtimeMinutes
            stillUrl
            voteAverage
          }
        }
        title
        tagline
        overview
        releaseDate
        releaseYear
        runtimeMinutes
        voteAverage
        voteCount
        popularity
        certification
        director
        cinematographer
        language
        quality
        budget
        collectionId
        collectionName
        productionCompanies {
          id
          name
          logoUrl
        }
        posterUrl
        cleanPosterUrl
        backdropUrl
        logoUrl
        posterTheme {
          bgFrom
          bgTo
          accent
          ink
          motif
        }
        genres {
          id
          name
          slug
        }
        cast {
          id
          name
          character
          department
          profileUrl
        }
        watchAvailability {
          region
          link
          flatrate {
            providerId
            providerName
            tier
            shortCode
          }
          rent {
            providerId
            providerName
            tier
            shortCode
          }
          buy {
            providerId
            providerName
            tier
            shortCode
          }
        }
        videos {
          id
          name
          key
          site
          type
        }
        similar {
          id
          tmdbId
          mediaType
          seasonsCount
          title
          releaseYear
          runtimeMinutes
          voteAverage
          director
          posterUrl
          posterTheme {
            bgFrom
            bgTo
            accent
            ink
            motif
          }
          genres {
            id
            name
            slug
          }
          primaryProviders
        }
      }
      movies {
        id
        tmdbId
        mediaType
        seasonsCount
        episodesCount
        seasons {
          id
          seasonNumber
          name
          episodeCount
          airDate
          overview
        }
        initialSeason {
          id
          seasonNumber
          name
          overview
          airDate
          episodes {
            id
            episodeNumber
            seasonNumber
            name
            overview
            airDate
            runtimeMinutes
            stillUrl
            voteAverage
          }
        }
        title
        tagline
        overview
        releaseDate
        releaseYear
        runtimeMinutes
        voteAverage
        voteCount
        popularity
        certification
        director
        cinematographer
        language
        quality
        budget
        collectionId
        collectionName
        productionCompanies {
          id
          name
          logoUrl
        }
        posterUrl
        cleanPosterUrl
        backdropUrl
        logoUrl
        posterTheme {
          bgFrom
          bgTo
          accent
          ink
          motif
        }
        genres {
          id
          name
          slug
        }
        cast {
          id
          name
          character
          department
          profileUrl
        }
        watchAvailability {
          region
          link
          flatrate {
            providerId
            providerName
            tier
            shortCode
          }
          rent {
            providerId
            providerName
            tier
            shortCode
          }
          buy {
            providerId
            providerName
            tier
            shortCode
          }
        }
        videos {
          id
          name
          key
          site
          type
        }
        similar {
          id
          tmdbId
          mediaType
          seasonsCount
          title
          releaseYear
          runtimeMinutes
          voteAverage
          director
          posterUrl
          posterTheme {
            bgFrom
            bgTo
            accent
            ink
            motif
          }
          genres {
            id
            name
            slug
          }
          primaryProviders
        }
      }
      networkRows {
        slug
        name
        movies {
          id
          tmdbId
          mediaType
          seasonsCount
          episodesCount
          title
          tagline
          overview
          releaseDate
          releaseYear
          runtimeMinutes
          voteAverage
          voteCount
          popularity
          certification
          director
          cinematographer
          language
          quality
          budget
          collectionId
          collectionName
          productionCompanies {
            id
            name
            logoUrl
          }
          posterUrl
          cleanPosterUrl
          backdropUrl
          logoUrl
          posterTheme {
            bgFrom
            bgTo
            accent
            ink
            motif
          }
          genres {
            id
            name
            slug
          }
          cast {
            id
            name
            character
            department
            profileUrl
          }
          watchAvailability {
            region
            link
            flatrate {
              providerId
              providerName
              tier
              shortCode
            }
            rent {
              providerId
              providerName
              tier
              shortCode
            }
            buy {
              providerId
              providerName
              tier
              shortCode
            }
          }
          videos {
            id
            name
            key
            site
            type
          }
          similar {
            id
            tmdbId
            mediaType
            seasonsCount
            title
            releaseYear
            runtimeMinutes
            voteAverage
            director
            posterUrl
            posterTheme {
              bgFrom
              bgTo
              accent
              ink
              motif
            }
            genres {
              id
              name
              slug
            }
            primaryProviders
          }
        }
      }
    }
  }
`;

export const CLIENT_CATALOG_APPEND_QUERY = /* GraphQL */ `
  query GetStreamingCatalogPage(
    $region: String = "ALL"
    $mediaType: String = "ALL"
    $genre: String
    $provider: String
    $studio: String
    $network: String
    $search: String
    $sortBy: String = "POPULARITY"
    $page: Int = 1
  ) {
    streamingPage(
      region: $region
      mediaType: $mediaType
      genre: $genre
      provider: $provider
      studio: $studio
      network: $network
      search: $search
      sortBy: $sortBy
      page: $page
    ) {
      region
      dataSource
      resolvedInMs
      totalCount
      page
      totalPages
      hasMore
      movies {
        id
        tmdbId
        mediaType
        seasonsCount
        episodesCount
        title
        tagline
        overview
        releaseDate
        releaseYear
        runtimeMinutes
        voteAverage
        voteCount
        popularity
        certification
        director
        cinematographer
        language
        quality
        posterUrl
        cleanPosterUrl
        backdropUrl
        logoUrl
        posterTheme {
          bgFrom
          bgTo
          accent
          ink
          motif
        }
        genres {
          id
          name
          slug
        }
      }
    }
  }
`;

export const CLIENT_CATALOG_PAGE_QUERY = /* GraphQL */ `
  query GetStreamingCatalogFiltered(
    $region: String = "ALL"
    $mediaType: String = "ALL"
    $genre: String
    $provider: String
    $studio: String
    $network: String
    $search: String
    $sortBy: String = "POPULARITY"
    $page: Int = 1
  ) {
    streamingPage(
      region: $region
      mediaType: $mediaType
      genre: $genre
      provider: $provider
      studio: $studio
      network: $network
      search: $search
      sortBy: $sortBy
      page: $page
    ) {
      region
      dataSource
      resolvedInMs
      totalCount
      page
      totalPages
      hasMore
      availableProviders
      genres {
        id
        name
        slug
        count
      }
      movies {
        id
        tmdbId
        mediaType
        seasonsCount
        episodesCount
        title
        tagline
        overview
        releaseDate
        releaseYear
        runtimeMinutes
        voteAverage
        voteCount
        popularity
        certification
        director
        cinematographer
        language
        quality
        posterUrl
        cleanPosterUrl
        backdropUrl
        logoUrl
        posterTheme {
          bgFrom
          bgTo
          accent
          ink
          motif
        }
        genres {
          id
          name
          slug
        }
      }
    }
  }
`;

export const CLIENT_SEARCH_QUERY = /* GraphQL */ `
  query SearchCatalog($query: String!, $mediaType: String = "ALL", $region: String = "ALL") {
    search(query: $query, mediaType: $mediaType, region: $region) {
      id
      tmdbId
      mediaType
      seasonsCount
      episodesCount
      title
      tagline
      overview
      releaseDate
      releaseYear
      runtimeMinutes
      voteAverage
      voteCount
      popularity
      certification
      director
      cinematographer
      language
      quality
      posterUrl
      cleanPosterUrl
      backdropUrl
      logoUrl
      posterTheme {
        bgFrom
        bgTo
        accent
        ink
        motif
      }
      genres {
        id
        name
        slug
      }
      watchAvailability {
        region
        link
        flatrate {
          providerId
          providerName
          tier
          shortCode
        }
        rent {
          providerId
          providerName
          tier
          shortCode
        }
        buy {
          providerId
          providerName
          tier
          shortCode
        }
      }
      videos {
        id
        name
        key
        site
        type
      }
    }
  }
`;

export const CLIENT_MOVIE_DETAIL_QUERY = /* GraphQL */ `
  query GetMovieDetail($id: ID!, $region: String = "ALL") {
    movie(id: $id, region: $region) {
      id
      tmdbId
      mediaType
      seasonsCount
      episodesCount
      seasons {
        id
        seasonNumber
        name
        episodeCount
        airDate
        overview
      }
      initialSeason {
        id
        seasonNumber
        name
        overview
        airDate
        episodes {
          id
          episodeNumber
          seasonNumber
          name
          overview
          airDate
          runtimeMinutes
          stillUrl
          voteAverage
        }
      }
      title
      tagline
      overview
      releaseDate
      releaseYear
      runtimeMinutes
      voteAverage
      voteCount
      popularity
      certification
      director
      cinematographer
      language
      quality
      budget
      collectionId
      collectionName
      productionCompanies {
        id
        name
        logoUrl
      }
      posterUrl
      cleanPosterUrl
      backdropUrl
      logoUrl
      posterTheme {
        bgFrom
        bgTo
        accent
        ink
        motif
      }
      genres {
        id
        name
        slug
      }
      cast {
        id
        name
        character
        department
        profileUrl
      }
      watchAvailability {
        region
        link
        flatrate {
          providerId
          providerName
          tier
          shortCode
        }
        rent {
          providerId
          providerName
          tier
          shortCode
        }
        buy {
          providerId
          providerName
          tier
          shortCode
        }
      }
      videos {
        id
        name
        key
        site
        type
      }
      similar {
        id
        tmdbId
        mediaType
        seasonsCount
        title
        releaseYear
        runtimeMinutes
        voteAverage
        director
        posterUrl
        posterTheme {
          bgFrom
          bgTo
          accent
          ink
          motif
        }
        genres {
          id
          name
          slug
        }
        primaryProviders
      }
    }
  }
`;

export const CLIENT_TV_SEASON_QUERY = /* GraphQL */ `
  query GetTvSeason($seriesId: ID!, $seasonNumber: Int!) {
    tvSeason(seriesId: $seriesId, seasonNumber: $seasonNumber) {
      id
      seasonNumber
      name
      overview
      airDate
      episodes {
        id
        episodeNumber
        seasonNumber
        name
        overview
        airDate
        runtimeMinutes
        stillUrl
        voteAverage
      }
    }
  }
`;

export const CLIENT_MOVIE_COLLECTION_QUERY = /* GraphQL */ `
  query GetMovieCollection($id: Int!) {
    movieCollection(id: $id) {
      id
      name
      overview
      posterUrl
      backdropUrl
      parts {
        id
        tmdbId
        mediaType
        seasonsCount
        title
        releaseDate
        releaseYear
        runtimeMinutes
        voteAverage
        director
        posterUrl
        posterTheme {
          bgFrom
          bgTo
          accent
          ink
          motif
        }
        genres {
          id
          name
          slug
        }
        primaryProviders
      }
    }
  }
`;

export type CatalogSlicePayload = Pick<
  StreamingPagePayload,
  | 'movies'
  | 'page'
  | 'totalPages'
  | 'hasMore'
  | 'totalCount'
  | 'genres'
  | 'availableProviders'
  | 'region'
  | 'dataSource'
  | 'resolvedInMs'
>;

export interface CatalogSliceParams {
  mediaType: string;
  genre: string;
  provider: string;
  studio: string;
  network: string;
  sortBy: string;
  page?: number;
}

const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;
const catalogSliceCache = new Map<string, { expiresAt: number; payload: CatalogSlicePayload }>();
const inflightCatalogSliceRequests = new Map<
  string,
  Promise<{ payload: CatalogSlicePayload; trace?: GraphQLTrace }>
>();
const movieDetailCache = new Map<string, Movie>();
const tvSeasonCache = new Map<string, TvSeason>();
const movieCollectionCache = new Map<number, MovieCollection>();
const inflightMovieDetailRequests = new Map<
  string,
  Promise<{ movie: Movie | null; trace?: GraphQLTrace }>
>();
const inflightTvSeasonRequests = new Map<
  string,
  Promise<{ season: TvSeason | null; trace?: GraphQLTrace }>
>();
const inflightMovieCollectionRequests = new Map<
  number,
  Promise<{ collection: MovieCollection | null; trace?: GraphQLTrace }>
>();

function buildCatalogSliceKey(params: CatalogSliceParams): string {
  return [
    params.mediaType || 'ALL',
    params.genre || 'all',
    params.provider || 'all',
    params.studio || 'all',
    params.network || 'all',
    params.sortBy || 'POPULARITY',
    params.page ?? 1,
  ].join('|');
}

export function getCachedCatalogSlice(params: CatalogSliceParams): CatalogSlicePayload | null {
  const key = buildCatalogSliceKey(params);
  const entry = catalogSliceCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    catalogSliceCache.delete(key);
    return null;
  }
  return entry.payload;
}

export function setCachedCatalogSlice(
  params: CatalogSliceParams,
  payload: CatalogSlicePayload
): void {
  const key = buildCatalogSliceKey(params);
  catalogSliceCache.set(key, {
    expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
    payload,
  });
}

export async function fetchCatalogSliceCached(
  params: CatalogSliceParams,
  operationName = 'GetStreamingCatalogFiltered'
): Promise<{ payload: CatalogSlicePayload; trace?: GraphQLTrace }> {
  const cached = getCachedCatalogSlice(params);
  if (cached) {
    return { payload: cached };
  }

  const key = buildCatalogSliceKey(params);
  const inflight = inflightCatalogSliceRequests.get(key);
  if (inflight) {
    return inflight;
  }

  const promise = (async () => {
    try {
      const { data, trace } = await runGraphQLRequest<{
        streamingPage: CatalogSlicePayload;
      }>(
        CLIENT_CATALOG_PAGE_QUERY,
        {
          region: 'ALL',
          mediaType: params.mediaType,
          genre: params.genre === 'all' ? null : params.genre,
          provider: params.provider === 'all' ? null : params.provider,
          studio: params.studio === 'all' ? null : params.studio,
          network: params.network === 'all' ? null : params.network,
          sortBy: params.sortBy,
          page: params.page ?? 1,
        },
        operationName
      );
      setCachedCatalogSlice(params, data.streamingPage);
      return { payload: data.streamingPage, trace };
    } finally {
      inflightCatalogSliceRequests.delete(key);
    }
  })();

  inflightCatalogSliceRequests.set(key, promise);
  return promise;
}

export function prefetchCatalogSlice(params: CatalogSliceParams): void {
  const key = buildCatalogSliceKey(params);
  if (getCachedCatalogSlice(params) || inflightCatalogSliceRequests.has(key)) {
    return;
  }
  void fetchCatalogSliceCached(params, 'GetStreamingCatalogFiltered').catch(() => {
    // Ignore background prefetch errors
  });
}

export function getCachedMovieDetail(movieId: string): Movie | null {
  return movieDetailCache.get(movieId) ?? null;
}

export function setCachedMovieDetail(movie: Movie): void {
  movieDetailCache.set(movie.id, movie);
  if (movie.initialSeason) {
    tvSeasonCache.set(`${movie.id}:${movie.initialSeason.seasonNumber}`, movie.initialSeason);
  }
}

export function getCachedTvSeason(seriesId: string, seasonNumber: number): TvSeason | null {
  return tvSeasonCache.get(`${seriesId}:${seasonNumber}`) ?? null;
}

export function setCachedTvSeason(seriesId: string, season: TvSeason): void {
  tvSeasonCache.set(`${seriesId}:${season.seasonNumber}`, season);
}

export async function fetchMovieDetailCached(
  movieId: string,
  operationName = 'GetMovieDetail'
): Promise<{ movie: Movie | null; trace?: GraphQLTrace }> {
  const cached = getCachedMovieDetail(movieId);
  if (cached) {
    return { movie: cached };
  }

  const inflight = inflightMovieDetailRequests.get(movieId);
  if (inflight) {
    return inflight;
  }

  const promise = (async () => {
    try {
      const { data, trace } = await runGraphQLRequest<{ movie: Movie | null }>(
        CLIENT_MOVIE_DETAIL_QUERY,
        { id: movieId, region: 'ALL' },
        operationName
      );
      if (data.movie) {
        setCachedMovieDetail(data.movie);
      }
      return { movie: data.movie, trace };
    } finally {
      inflightMovieDetailRequests.delete(movieId);
    }
  })();

  inflightMovieDetailRequests.set(movieId, promise);
  return promise;
}

export function prefetchMovieDetail(movieId: string): void {
  if (getCachedMovieDetail(movieId) || inflightMovieDetailRequests.has(movieId)) {
    return;
  }
  void fetchMovieDetailCached(movieId, 'GetMovieDetail').catch(() => {
    // Ignore background prefetch errors
  });
}

export async function fetchTvSeasonCached(
  seriesId: string,
  seasonNumber: number,
  operationName = 'GetTvSeason'
): Promise<{ season: TvSeason | null; trace?: GraphQLTrace }> {
  const key = `${seriesId}:${seasonNumber}`;
  const cached = tvSeasonCache.get(key);
  if (cached) {
    return { season: cached };
  }

  const inflight = inflightTvSeasonRequests.get(key);
  if (inflight) {
    return inflight;
  }

  const promise = (async () => {
    try {
      const { data, trace } = await runGraphQLRequest<{ tvSeason: TvSeason | null }>(
        CLIENT_TV_SEASON_QUERY,
        { seriesId, seasonNumber },
        operationName
      );
      if (data.tvSeason) {
        setCachedTvSeason(seriesId, data.tvSeason);
      }
      return { season: data.tvSeason, trace };
    } finally {
      inflightTvSeasonRequests.delete(key);
    }
  })();

  inflightTvSeasonRequests.set(key, promise);
  return promise;
}

export function prefetchTvSeason(seriesId: string, seasonNumber: number): void {
  const key = `${seriesId}:${seasonNumber}`;
  if (tvSeasonCache.has(key) || inflightTvSeasonRequests.has(key)) {
    return;
  }
  void fetchTvSeasonCached(seriesId, seasonNumber, 'GetTvSeason').catch(() => {
    // Ignore background prefetch errors
  });
}

export function getCachedMovieCollection(collectionId: number): MovieCollection | null {
  return movieCollectionCache.get(collectionId) ?? null;
}

export async function fetchMovieCollectionCached(
  collectionId: number,
  operationName = 'GetMovieCollection'
): Promise<{ collection: MovieCollection | null; trace?: GraphQLTrace }> {
  const cached = movieCollectionCache.get(collectionId);
  if (cached) {
    return { collection: cached };
  }

  const inflight = inflightMovieCollectionRequests.get(collectionId);
  if (inflight) {
    return inflight;
  }

  const promise = (async () => {
    try {
      const { data, trace } = await runGraphQLRequest<{
        movieCollection: MovieCollection | null;
      }>(CLIENT_MOVIE_COLLECTION_QUERY, { id: collectionId }, operationName);
      if (data.movieCollection) {
        movieCollectionCache.set(collectionId, data.movieCollection);
      }
      return { collection: data.movieCollection, trace };
    } finally {
      inflightMovieCollectionRequests.delete(collectionId);
    }
  })();

  inflightMovieCollectionRequests.set(collectionId, promise);
  return promise;
}

export function prefetchMovieCollection(collectionId: number): void {
  if (
    !Number.isFinite(collectionId) ||
    collectionId <= 0 ||
    movieCollectionCache.has(collectionId) ||
    inflightMovieCollectionRequests.has(collectionId)
  ) {
    return;
  }
  void fetchMovieCollectionCached(collectionId, 'GetMovieCollection').catch(() => {
    // Ignore background prefetch errors
  });
}

export async function runGraphQLRequest<T>(
  query: string,
  variables: Record<string, unknown>,
  operationName: string,
  signal?: AbortSignal
): Promise<{ data: T; trace: GraphQLTrace }> {
  const started = performance.now();
  const declaredOpMatch = /^\s*(?:query|mutation|subscription)\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(
    query
  );
  const wireOperationName = declaredOpMatch?.[1] ?? undefined;
  const res = await fetch('/api/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      variables,
      ...(wireOperationName ? { operationName: wireOperationName } : {}),
    }),
    signal,
  });

  const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (!res.ok || json.errors?.length || !json.data) {
    throw new Error(json.errors?.[0]?.message || 'GraphQL request failed.');
  }

  const elapsed = Number((performance.now() - started).toFixed(2));
  const payloadAny = json.data as Record<string, unknown>;
  const pageData = payloadAny.streamingPage as StreamingPagePayload | undefined;
  const movieData = payloadAny.movie as Movie | undefined;
  const seasonData = payloadAny.tvSeason as TvSeason | undefined;

  const trace: GraphQLTrace = {
    operationName,
    query: query.trim(),
    variables,
    resolvedInMs: pageData?.resolvedInMs ?? elapsed,
    dataSource:
      pageData?.dataSource ?? (movieData || seasonData ? 'TMDB_OR_NODE' : 'GRAPHQL_API'),
    timestamp: new Date().toLocaleTimeString([], { hour12: false }),
    responsePreview: json.data,
  };

  return { data: json.data, trace };
}
