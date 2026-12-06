import type { GraphQLTrace, Movie, StreamingPagePayload, TvSeason } from './types';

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
    ) {
      region
      dataSource
      resolvedInMs
      totalCount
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

const movieDetailCache = new Map<string, Movie>();
const tvSeasonCache = new Map<string, TvSeason>();
const inflightMovieDetailRequests = new Map<
  string,
  Promise<{ movie: Movie | null; trace?: GraphQLTrace }>
>();
const inflightTvSeasonRequests = new Map<
  string,
  Promise<{ season: TvSeason | null; trace?: GraphQLTrace }>
>();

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
  void fetchMovieDetailCached(movieId, 'PrefetchMovieDetail').catch(() => {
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
  void fetchTvSeasonCached(seriesId, seasonNumber, 'PrefetchTvSeason').catch(() => {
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
  const res = await fetch('/api/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables, operationName }),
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
