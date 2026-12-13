export type RegionCode = 'ALL' | 'US' | 'GB' | 'CA' | 'JP' | 'DE';

export type MediaType = 'MOVIE' | 'SERIES';

export type SortOption = 'POPULARITY' | 'RATING' | 'RELEASE_YEAR';

export type PosterMotif =
  | 'orbital'
  | 'monolith'
  | 'wave'
  | 'prism'
  | 'spiral'
  | 'arch'
  | 'grid'
  | 'horizon'
  | 'beacon'
  | 'eclipse';

export interface PosterTheme {
  bgFrom: string;
  bgTo: string;
  accent: string;
  ink: string;
  motif: PosterMotif;
}

export interface Genre {
  id: number;
  name: string;
  slug: string;
  count?: number;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  department: string;
  profileUrl?: string | null;
}

export interface ProductionCompany {
  id: number;
  name: string;
  logoUrl: string | null;
}

export interface WatchProvider {
  providerId: number;
  providerName: string;
  tier: 'FLATRATE' | 'RENT' | 'BUY' | 'FREE';
  shortCode: string;
}

export interface WatchAvailability {
  region: RegionCode;
  link: string;
  flatrate: WatchProvider[];
  rent: WatchProvider[];
  buy: WatchProvider[];
}

export interface VideoAsset {
  id: string;
  name: string;
  key: string;
  site: string;
  type: 'Trailer' | 'Teaser' | 'Featurette';
  streamUrl?: string;
}

export interface SeasonSummary {
  id: number;
  seasonNumber: number;
  name: string;
  episodeCount: number;
  airDate: string | null;
  overview: string;
}

export interface Episode {
  id: number;
  episodeNumber: number;
  seasonNumber: number;
  name: string;
  overview: string;
  airDate: string | null;
  runtimeMinutes: number | null;
  stillUrl: string | null;
  voteAverage: number;
}

export interface TvSeason {
  id: number;
  seasonNumber: number;
  name: string;
  overview: string;
  airDate: string | null;
  episodes: Episode[];
}

export interface Movie {
  id: string;
  tmdbId: number;
  mediaType: MediaType;
  seasonsCount?: number | null;
  episodesCount?: number | null;
  seasons?: SeasonSummary[] | null;
  initialSeason?: TvSeason | null;
  title: string;
  tagline: string;
  overview: string;
  releaseDate: string;
  releaseYear: number;
  runtimeMinutes: number;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  certification: string;
  director: string;
  cinematographer: string;
  language: string;
  quality: string;
  budget?: number | null;
  collectionId?: number | null;
  collectionName?: string | null;
  productionCompanies?: ProductionCompany[];
  posterUrl: string | null;
  cleanPosterUrl: string | null;
  backdropUrl: string | null;
  logoUrl: string | null;
  posterTheme: PosterTheme;
  genres: Genre[];
  cast: CastMember[];
  watchAvailability: WatchAvailability;
  videos: VideoAsset[];
  similar: MovieSummary[];
}

export interface MovieSummary {
  id: string;
  tmdbId: number;
  mediaType: MediaType;
  seasonsCount?: number | null;
  title: string;
  releaseDate?: string;
  releaseYear: number;
  runtimeMinutes: number;
  voteAverage: number;
  director: string;
  posterUrl: string | null;
  posterTheme: PosterTheme;
  genres: Genre[];
  primaryProviders: string[];
}

export interface MovieCollection {
  id: number;
  name: string;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  parts: MovieSummary[];
}

export interface Studio {
  id: number;
  slug: string;
  name: string;
  logoUrl: string | null;
  accentColor: string;
  invertLogo?: boolean;
}

export interface Network {
  id: number;
  slug: string;
  name: string;
  logoUrl: string | null;
  accentColor: string;
  invertLogo?: boolean;
}

export interface NetworkShowcaseRow {
  slug: string;
  name: string;
  movies: Movie[];
}

export interface StreamingPagePayload {
  featured: Movie;
  movies: Movie[];
  totalCount: number;
  page?: number;
  totalPages?: number;
  hasMore?: boolean;
  genres: Genre[];
  availableProviders: string[];
  studios: Studio[];
  networks: Network[];
  networkRows?: NetworkShowcaseRow[];
  region: RegionCode;
  dataSource: 'TMDB_LIVE' | 'CURATED_NODE_CATALOG';
  resolvedInMs: number;
}

export interface GraphQLTrace {
  operationName: string;
  query: string;
  variables: Record<string, unknown>;
  resolvedInMs: number;
  dataSource: string;
  timestamp: string;
  responsePreview: unknown;
}
