import { buildSchema, graphql } from 'graphql';
import { CURATED_GENRES } from './cinema-catalog';
import {
  normalizeRegion,
  resolveMovieById,
  resolveMovieCollection,
  resolveSearchCatalog,
  resolveStreamingPage,
  resolveTvSeason,
} from './tmdb-service';
import type { StreamingPagePayload } from './types';

export const STREAMING_SCHEMA_SDL = /* GraphQL */ `
  type PosterTheme {
    bgFrom: String!
    bgTo: String!
    accent: String!
    ink: String!
    motif: String!
  }

  type Genre {
    id: Int!
    name: String!
    slug: String!
    count: Int
  }

  type CastMember {
    id: Int!
    name: String!
    character: String!
    department: String!
    profileUrl: String
  }

  type ProductionCompany {
    id: Int!
    name: String!
    logoUrl: String
  }

  type WatchProvider {
    providerId: Int!
    providerName: String!
    tier: String!
    shortCode: String!
  }

  type WatchAvailability {
    region: String!
    link: String!
    flatrate: [WatchProvider!]!
    rent: [WatchProvider!]!
    buy: [WatchProvider!]!
  }

  type VideoAsset {
    id: String!
    name: String!
    key: String!
    site: String!
    type: String!
  }

  type MovieSummary {
    id: ID!
    tmdbId: Int!
    mediaType: String!
    seasonsCount: Int
    title: String!
    releaseDate: String
    releaseYear: Int!
    runtimeMinutes: Int!
    voteAverage: Float!
    director: String!
    posterUrl: String
    posterTheme: PosterTheme!
    genres: [Genre!]!
    primaryProviders: [String!]!
  }

  type MovieCollection {
    id: Int!
    name: String!
    overview: String!
    posterUrl: String
    backdropUrl: String
    parts: [MovieSummary!]!
  }

  type SeasonSummary {
    id: Int!
    seasonNumber: Int!
    name: String!
    episodeCount: Int!
    airDate: String
    overview: String!
  }

  type Episode {
    id: Int!
    episodeNumber: Int!
    seasonNumber: Int!
    name: String!
    overview: String!
    airDate: String
    runtimeMinutes: Int
    stillUrl: String
    voteAverage: Float!
  }

  type TvSeason {
    id: Int!
    seasonNumber: Int!
    name: String!
    overview: String!
    airDate: String
    episodes: [Episode!]!
  }

  type Movie {
    id: ID!
    tmdbId: Int!
    mediaType: String!
    seasonsCount: Int
    episodesCount: Int
    seasons: [SeasonSummary!]
    initialSeason: TvSeason
    title: String!
    tagline: String!
    overview: String!
    releaseDate: String!
    releaseYear: Int!
    runtimeMinutes: Int!
    voteAverage: Float!
    voteCount: Int!
    popularity: Float!
    certification: String!
    director: String!
    cinematographer: String!
    language: String!
    quality: String!
    budget: Int
    collectionId: Int
    collectionName: String
    productionCompanies: [ProductionCompany!]
    posterUrl: String
    cleanPosterUrl: String
    backdropUrl: String
    logoUrl: String
    posterTheme: PosterTheme!
    genres: [Genre!]!
    cast: [CastMember!]!
    watchAvailability: WatchAvailability!
    videos: [VideoAsset!]!
    similar: [MovieSummary!]!
  }

  type Studio {
    id: Int!
    slug: String!
    name: String!
    logoUrl: String
    accentColor: String!
    invertLogo: Boolean
  }

  type Network {
    id: Int!
    slug: String!
    name: String!
    logoUrl: String
    accentColor: String!
    invertLogo: Boolean
  }

  type NetworkShowcaseRow {
    slug: String!
    name: String!
    movies: [Movie!]!
  }

  type StreamingPagePayload {
    featured: Movie!
    movies: [Movie!]!
    totalCount: Int!
    page: Int!
    totalPages: Int!
    hasMore: Boolean!
    genres: [Genre!]!
    availableProviders: [String!]!
    studios: [Studio!]!
    networks: [Network!]!
    networkRows: [NetworkShowcaseRow!]
    region: String!
    dataSource: String!
    resolvedInMs: Float!
  }

  type Query {
    streamingPage(
      region: String = "ALL"
      mediaType: String = "ALL"
      genre: String
      provider: String
      studio: String
      network: String
      search: String
      sortBy: String = "POPULARITY"
      page: Int = 1
    ): StreamingPagePayload!

    movie(id: ID!, region: String = "ALL"): Movie

    movieCollection(id: Int!): MovieCollection

    tvSeason(seriesId: ID!, seasonNumber: Int!): TvSeason

    search(query: String!, mediaType: String = "ALL", region: String = "ALL"): [Movie!]!

    genres: [Genre!]!

    providers(region: String = "ALL"): [String!]!
  }
`;

export const schema = buildSchema(STREAMING_SCHEMA_SDL);

const rootValue = {
  streamingPage: async (args: {
    region?: string;
    mediaType?: string;
    genre?: string;
    provider?: string;
    studio?: string;
    network?: string;
    search?: string;
    sortBy?: string;
    page?: number;
  }) => {
    return resolveStreamingPage(args);
  },
  movie: async (args: { id: string; region?: string }) => {
    return resolveMovieById(args.id, args.region);
  },
  movieCollection: async (args: { id: number }) => {
    return resolveMovieCollection(args.id);
  },
  tvSeason: async (args: { seriesId: string; seasonNumber: number }) => {
    return resolveTvSeason(args.seriesId, args.seasonNumber);
  },
  search: async (args: { query: string; mediaType?: string; region?: string }) => {
    return resolveSearchCatalog(args.query, args.mediaType, args.region);
  },
  genres: async () => {
    return CURATED_GENRES;
  },
  providers: async (args: { region?: string }) => {
    const payload = await resolveStreamingPage({ region: normalizeRegion(args.region) });
    return payload.availableProviders;
  },
};

export async function executeGraphQLQuery<T = Record<string, unknown>>(
  source: string,
  variableValues?: Record<string, unknown>,
  operationName?: string
) {
  const result = await graphql({
    schema,
    source,
    rootValue,
    variableValues,
    operationName,
  });

  const plainData =
    result.data !== undefined && result.data !== null
      ? (JSON.parse(JSON.stringify(result.data)) as T)
      : undefined;

  return {
    data: plainData,
    errors: result.errors?.map((e) => ({ message: e.message })),
  };
}

export const SSR_STREAMING_PAGE_QUERY = /* GraphQL */ `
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

export async function getInitialSSRStreamingPage(
  region = 'ALL'
): Promise<StreamingPagePayload> {
  const result = await executeGraphQLQuery<{ streamingPage: StreamingPagePayload }>(
    SSR_STREAMING_PAGE_QUERY,
    { region, mediaType: 'ALL', sortBy: 'POPULARITY' },
    'GetStreamingPage'
  );
  if (!result.data?.streamingPage) {
    return resolveStreamingPage({ region, mediaType: 'ALL' });
  }
  return result.data.streamingPage;
}
