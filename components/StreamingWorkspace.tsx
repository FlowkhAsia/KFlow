'use client';

import { ChevronDown, Film } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  CLIENT_STREAMING_PAGE_QUERY,
  fetchMovieDetailCached,
  getCachedMovieDetail,
  runGraphQLRequest,
} from '@/lib/graphql-client';
import type {
  Episode,
  GraphQLTrace,
  Movie,
  Network,
  SortOption,
  StreamingPagePayload,
  Studio,
} from '@/lib/types';
import CinemaPlayerModal from './CinemaPlayerModal';
import GraphQLInspectorDrawer from './GraphQLInspectorDrawer';
import HeroSpotlight from './HeroSpotlight';
import MobileFloatingNav from './MobileFloatingNav';
import MovieCard from './MovieCard';
import MovieDetailModal from './MovieDetailModal';
import MovieRow from './MovieRow';
import SearchModal from './SearchModal';
import StudioRow from './StudioRow';
import TopNav, { type NavSection } from './TopNav';

interface StreamingWorkspaceProps {
  initialData: StreamingPagePayload;
}

type MediaFilter = 'ALL' | 'MOVIE' | 'SERIES';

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

export default function StreamingWorkspace({ initialData }: StreamingWorkspaceProps) {
  const catalogRef = useRef<HTMLElement | null>(null);

  const [catalog, setCatalog] = useState<StreamingPagePayload>(initialData);
  const [activeMediaType, setActiveMediaType] = useState<MediaFilter>('ALL');
  const [activeGenre, setActiveGenre] = useState<string>('all');
  const [activeProvider, setActiveProvider] = useState<string>('all');
  const [activeStudio, setActiveStudio] = useState<string>('all');
  const [activeNetwork, setActiveNetwork] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('POPULARITY');
  const [activeNav, setActiveNav] = useState<NavSection>('discover');

  const watchlistIds = useSyncExternalStore(
    subscribeWatchlist,
    getWatchlistSnapshot,
    getServerWatchlistSnapshot
  );
  const [isUpdatingCatalog, setIsUpdatingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [playingTarget, setPlayingTarget] = useState<{
    movie: Movie;
    episode?: Episode | null;
  } | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [latestTrace, setLatestTrace] = useState<GraphQLTrace | null>(null);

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

  const handleRecordTrace = useCallback((trace: GraphQLTrace) => {
    setLatestTrace(trace);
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
      setIsUpdatingCatalog(true);
      setCatalogError(null);
      try {
        const { data, trace } = await runGraphQLRequest<{
          streamingPage: StreamingPagePayload;
        }>(
          CLIENT_STREAMING_PAGE_QUERY,
          {
            region: 'ALL',
            mediaType: params.mediaType,
            genre: params.genre === 'all' ? null : params.genre,
            provider: params.provider === 'all' ? null : params.provider,
            studio: params.studio === 'all' ? null : params.studio,
            network: params.network === 'all' ? null : params.network,
            sortBy: params.sortBy,
          },
          'GetStreamingPage'
        );
        setCatalog(data.streamingPage);
        setLatestTrace(trace);
      } catch (err) {
        setCatalogError(
          err instanceof Error ? err.message : 'Unable to refresh catalog via GraphQL.'
        );
      } finally {
        setIsUpdatingCatalog(false);
      }
    },
    []
  );

  const handleGenreChange = (nextGenre: string) => {
    setActiveGenre(nextGenre);
    if (activeNav === 'watchlist' || activeNav === 'discover') setActiveNav('popular');
    void fetchCatalogViaGraphQL({
      mediaType: activeMediaType,
      genre: nextGenre,
      provider: activeProvider,
      studio: activeStudio,
      network: activeNetwork,
      sortBy,
    });
  };

  const handleProviderChange = (nextProvider: string) => {
    setActiveProvider(nextProvider);
    if (activeNav === 'watchlist' || activeNav === 'discover') setActiveNav('popular');
    void fetchCatalogViaGraphQL({
      mediaType: activeMediaType,
      genre: activeGenre,
      provider: nextProvider,
      studio: activeStudio,
      network: activeNetwork,
      sortBy,
    });
  };

  const handleStudioChange = (nextStudio: string) => {
    setActiveStudio(nextStudio);
    setActiveNetwork('all');
    setActiveMediaType('ALL');
    setActiveGenre('all');
    setActiveProvider('all');
    setSortBy('POPULARITY');
    if (activeNav === 'watchlist' || activeNav === 'discover') setActiveNav('popular');
    void fetchCatalogViaGraphQL({
      mediaType: 'ALL',
      genre: 'all',
      provider: 'all',
      studio: nextStudio,
      network: 'all',
      sortBy: 'POPULARITY',
    });
    if (nextStudio !== 'all') {
      catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleNetworkChange = (nextNetwork: string) => {
    setActiveNetwork(nextNetwork);
    setActiveStudio('all');
    setActiveMediaType(nextNetwork === 'all' ? 'ALL' : 'SERIES');
    setActiveGenre('all');
    setActiveProvider('all');
    setSortBy('POPULARITY');
    if (activeNav === 'watchlist' || activeNav === 'discover') setActiveNav('series');
    void fetchCatalogViaGraphQL({
      mediaType: nextNetwork === 'all' ? 'ALL' : 'SERIES',
      genre: 'all',
      provider: 'all',
      studio: 'all',
      network: nextNetwork,
      sortBy: 'POPULARITY',
    });
    if (nextNetwork !== 'all') {
      catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSortChange = (nextSort: SortOption) => {
    setSortBy(nextSort);
    if (activeNav === 'discover') setActiveNav('popular');
    void fetchCatalogViaGraphQL({
      mediaType: activeMediaType,
      genre: activeGenre,
      provider: activeProvider,
      studio: activeStudio,
      network: activeNetwork,
      sortBy: nextSort,
    });
  };

  const handleNavigate = (section: NavSection) => {
    setActiveNav(section);

    if (section === 'discover') {
      const needsRefresh =
        activeMediaType !== 'ALL' ||
        activeGenre !== 'all' ||
        activeProvider !== 'all' ||
        activeStudio !== 'all' ||
        activeNetwork !== 'all' ||
        sortBy !== 'POPULARITY';
      setActiveMediaType('ALL');
      setActiveGenre('all');
      setActiveProvider('all');
      setActiveStudio('all');
      setActiveNetwork('all');
      setSortBy('POPULARITY');
      if (needsRefresh) {
        void fetchCatalogViaGraphQL({
          mediaType: 'ALL',
          genre: 'all',
          provider: 'all',
          studio: 'all',
          network: 'all',
          sortBy: 'POPULARITY',
        });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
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
    } else if (
      section === 'watchlist' &&
      (activeMediaType !== 'ALL' || activeStudio !== 'all' || activeNetwork !== 'all')
    ) {
      setActiveMediaType('ALL');
      setActiveStudio('all');
      setActiveNetwork('all');
      void fetchCatalogViaGraphQL({
        mediaType: 'ALL',
        genre: 'all',
        provider: 'all',
        studio: 'all',
        network: 'all',
        sortBy: 'POPULARITY',
      });
    }

    catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSelectMovieById = useCallback(
    async (movieId: string) => {
      const cached = getCachedMovieDetail(movieId);
      if (cached) {
        setSelectedMovie(cached);
        return;
      }
      const match =
        catalog.movies.find((m) => m.id === movieId) ||
        (catalog.featured.id === movieId ? catalog.featured : null) ||
        initialData.movies.find((m) => m.id === movieId);
      if (match) {
        setSelectedMovie(match);
        return;
      }
      try {
        const { movie, trace } = await fetchMovieDetailCached(movieId, 'GetMovieDetail');
        if (movie) {
          if (trace) setLatestTrace(trace);
          setSelectedMovie(movie);
        }
      } catch {
        // Ignore transient lookup error
      }
    },
    [catalog.movies, catalog.featured, initialData.movies]
  );

  const watchlistSet = useMemo(() => new Set(watchlistIds), [watchlistIds]);

  const displayedMovies = useMemo(() => {
    if (activeNav === 'watchlist') {
      return catalog.movies.filter((m) => watchlistIds.includes(m.id));
    }
    return catalog.movies;
  }, [activeNav, catalog.movies, watchlistIds]);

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
  const topProviderRow = useMemo(() => {
    const counts = new Map<string, Movie[]>();
    for (const movie of catalog.movies) {
      for (const p of movie.watchAvailability.flatrate) {
        const list = counts.get(p.providerName) ?? [];
        if (!list.some((m) => m.id === movie.id)) {
          list.push(movie);
          counts.set(p.providerName, list);
        }
      }
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1].length - a[1].length);
    if (sorted.length === 0 || sorted[0][1].length < 2) return null;
    return { providerName: sorted[0][0], movies: sorted[0][1] };
  }, [catalog.movies]);

  const dynamicGenreRows = useMemo(() => {
    const rows: {
      title: string;
      slug: string;
      movies: Movie[];
      variant: 'landscape' | 'poster';
    }[] = [];

    for (const genre of catalog.genres) {
      if (rows.length >= 3) break;
      const matching = catalog.movies.filter((m) =>
        m.genres.some((g) => g.slug === genre.slug)
      );
      if (matching.length >= 2) {
        rows.push({
          title: genre.name,
          slug: genre.slug,
          movies: matching,
          variant: rows.length % 2 === 0 ? 'landscape' : 'poster',
        });
      }
    }

    if (rows.length === 0 && catalog.movies.length > 0) {
      rows.push({
        title: 'Critically Acclaimed',
        slug: 'all',
        movies: catalog.movies,
        variant: 'landscape',
      });
    }
    return rows;
  }, [catalog.genres, catalog.movies]);

  const myListRow = useMemo(
    () => catalog.movies.filter((m) => watchlistSet.has(m.id)),
    [catalog.movies, watchlistSet]
  );

  const studiosList: Studio[] = useMemo(() => catalog.studios ?? [], [catalog.studios]);
  const networksList: Network[] = useMemo(() => catalog.networks ?? [], [catalog.networks]);
  const selectedStudioObj = useMemo(
    () => studiosList.find((s) => s.slug === activeStudio) ?? null,
    [studiosList, activeStudio]
  );
  const selectedNetworkObj = useMemo(
    () => networksList.find((n) => n.slug === activeNetwork) ?? null,
    [networksList, activeNetwork]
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
      : 'New & Popular';

  return (
    <div className="min-h-screen bg-[#141414] text-white">
      <TopNav
        activeSection={activeNav}
        onNavigate={handleNavigate}
        onOpenSearch={() => setIsSearchOpen(true)}
      />

      <main>
        <motion.div
          initial={{ opacity: 0.94 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.25 }}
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
            watchlistSet={watchlistSet}
            isPaused={Boolean(selectedMovie || playingTarget || isSearchOpen || isInspectorOpen)}
            onWatch={(movie) => setPlayingTarget({ movie })}
            onInspect={(movie) => setSelectedMovie(movie)}
            onToggleWatchlist={handleToggleWatchlist}
          />
        </motion.div>

        {/* Overlapping Content Rows / Filtered Grid */}
        <section
          ref={catalogRef}
          id="catalog-section"
          className={`relative z-20 mx-auto max-w-[1800px] pb-16 ${
            isFilteredGrid ? 'pt-24 md:pt-28' : '-mt-10 md:-mt-12'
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

              {networksList.length > 0 && (
                <StudioRow
                  title="Networks"
                  studios={networksList}
                  activeStudioSlug={activeNetwork}
                  onSelectStudio={(network) => handleNetworkChange(network.slug)}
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

              {topProviderRow && (
                <MovieRow
                  title={`Streaming on ${topProviderRow.providerName}`}
                  movies={topProviderRow.movies}
                  variant="poster"
                  watchlistSet={watchlistSet}
                  onSelectMovie={(m) => setSelectedMovie(m)}
                  onPlayMovie={(m) => setPlayingTarget({ movie: m })}
                  onToggleWatchlist={handleToggleWatchlist}
                  onExploreAll={() =>
                    handleProviderChange(topProviderRow.providerName.toLowerCase())
                  }
                />
              )}

              {dynamicGenreRows.map((row) => (
                <MovieRow
                  key={row.title}
                  title={row.title}
                  movies={row.movies}
                  variant={row.variant}
                  watchlistSet={watchlistSet}
                  onSelectMovie={(m) => setSelectedMovie(m)}
                  onPlayMovie={(m) => setPlayingTarget({ movie: m })}
                  onToggleWatchlist={handleToggleWatchlist}
                  onExploreAll={() => handleGenreChange(row.slug)}
                />
              ))}
            </div>
          ) : (
            /* Mode B: Filtered Grid (TV Series / Movies / New & Popular / My List) */
            <div className="px-4 sm:px-7 md:px-10 lg:px-12 xl:px-14 2xl:px-16">
              <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-5">
                  <h2 className="font-display text-3xl font-bold tracking-tight text-white">
                    {gridHeading}
                  </h2>

                  {activeNav !== 'watchlist' && (
                    <div className="relative inline-flex items-center">
                      <label htmlFor="catalog-genre-select" className="sr-only">
                        Genres
                      </label>
                      <select
                        id="catalog-genre-select"
                        value={activeGenre}
                        onChange={(e) => handleGenreChange(e.target.value)}
                        className="appearance-none rounded-full bg-white/12 py-1.5 pl-4 pr-9 text-sm font-medium text-white backdrop-blur-xl ring-1 ring-inset ring-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:bg-white/20 focus:ring-white/45 focus:outline-none"
                      >
                        <option value="all" className="bg-[#141414] text-white">
                          Genres
                        </option>
                        {catalog.genres.map((g) => (
                          <option
                            key={g.slug}
                            value={g.slug}
                            className="bg-[#141414] text-white"
                          >
                            {g.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute right-3 h-4 w-4 text-white/85"
                        aria-hidden="true"
                      />
                    </div>
                  )}
                </div>

                {activeNav !== 'watchlist' && (
                  <div className="flex flex-wrap items-center gap-3">
                    {studiosList.length > 0 && (
                      <select
                        aria-label="Studio"
                        value={activeStudio}
                        onChange={(e) => handleStudioChange(e.target.value)}
                        className="rounded-full bg-white/12 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-xl ring-1 ring-inset ring-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:bg-white/20 focus:ring-white/45 focus:outline-none"
                      >
                        <option value="all" className="bg-[#141414] text-white">
                          All Studios
                        </option>
                        {studiosList.map((s) => (
                          <option
                            key={s.id}
                            value={s.slug}
                            className="bg-[#141414] text-white"
                          >
                            {s.name}
                          </option>
                        ))}
                      </select>
                    )}

                    {networksList.length > 0 && (
                      <select
                        aria-label="Network"
                        value={activeNetwork}
                        onChange={(e) => handleNetworkChange(e.target.value)}
                        className="rounded-full bg-white/12 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-xl ring-1 ring-inset ring-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:bg-white/20 focus:ring-white/45 focus:outline-none"
                      >
                        <option value="all" className="bg-[#141414] text-white">
                          All Networks
                        </option>
                        {networksList.map((n) => (
                          <option
                            key={n.id}
                            value={n.slug}
                            className="bg-[#141414] text-white"
                          >
                            {n.name}
                          </option>
                        ))}
                      </select>
                    )}

                    <select
                      aria-label="Streaming Service"
                      value={activeProvider}
                      onChange={(e) => handleProviderChange(e.target.value)}
                      className="rounded-full bg-white/12 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-xl ring-1 ring-inset ring-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:bg-white/20 focus:ring-white/45 focus:outline-none"
                    >
                      <option value="all" className="bg-[#141414] text-white">
                        All Services
                      </option>
                      {catalog.availableProviders.map((provider) => (
                        <option
                          key={provider}
                          value={provider.toLowerCase()}
                          className="bg-[#141414] text-white"
                        >
                          {provider}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Sort catalog"
                      value={sortBy}
                      onChange={(e) => handleSortChange(e.target.value as SortOption)}
                      className="rounded-full bg-white/12 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-xl ring-1 ring-inset ring-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all hover:bg-white/20 focus:ring-white/45 focus:outline-none"
                    >
                      <option value="POPULARITY" className="bg-[#141414] text-white">
                        Suggestions For You
                      </option>
                      <option value="RATING" className="bg-[#141414] text-white">
                        Top Rated
                      </option>
                      <option value="RELEASE_YEAR" className="bg-[#141414] text-white">
                        Year Released
                      </option>
                    </select>
                  </div>
                )}
              </div>

              {displayedMovies.length === 0 ? (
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
                <div
                  className={`grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3 md:grid-cols-5 md:gap-3.5 lg:grid-cols-6 lg:gap-4 xl:grid-cols-7 2xl:grid-cols-8 transition-opacity duration-200 ${
                    isUpdatingCatalog ? 'opacity-60' : 'opacity-100'
                  }`}
                >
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
              )}
            </div>
          )}
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 bg-[#141414]">
        <div className="mx-auto flex max-w-[1800px] flex-col justify-between gap-4 px-4 pt-10 pb-24 text-xs text-[#808080] sm:flex-row sm:items-center sm:px-7 md:px-10 md:py-10 lg:px-12 xl:px-14 2xl:px-16">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-display text-sm font-bold tracking-tight text-[#E50914]">
              KFLOW
            </span>
            <button
              type="button"
              onClick={() => setIsInspectorOpen(true)}
              className="hover:text-[#E5E5E5] hover:underline"
            >
              GraphQL API Explorer
            </button>
          </div>
          <p>
            TMDB metadata & global watch providers ·{' '}
            {catalog.dataSource === 'TMDB_LIVE' ? 'Live TMDB Feed' : 'Curated Catalog'}
          </p>
        </div>
      </footer>

      {/* Interactive Modals */}
      {selectedMovie && (
        <MovieDetailModal
          key={selectedMovie.id}
          initialMovie={selectedMovie}
          isInWatchlist={watchlistSet.has(selectedMovie.id)}
          onClose={() => setSelectedMovie(null)}
          onWatch={(m, ep) => {
            setSelectedMovie(null);
            setPlayingTarget({ movie: m, episode: ep ?? null });
          }}
          onToggleWatchlist={handleToggleWatchlist}
          onSelectMovieById={handleSelectMovieById}
          onTrace={handleRecordTrace}
        />
      )}

      {playingTarget && (
        <CinemaPlayerModal
          movie={playingTarget.movie}
          episode={playingTarget.episode}
          onClose={() => setPlayingTarget(null)}
        />
      )}

      {isSearchOpen && (
        <SearchModal
          initialMovies={catalog.movies}
          onClose={() => setIsSearchOpen(false)}
          onSelectMovie={(m) => setSelectedMovie(m)}
          onPlayMovie={(m) => setPlayingTarget({ movie: m })}
          onTrace={handleRecordTrace}
        />
      )}

      {isInspectorOpen && (
        <GraphQLInspectorDrawer
          latestTrace={latestTrace}
          onClose={() => setIsInspectorOpen(false)}
        />
      )}

      {!selectedMovie && !playingTarget && !isSearchOpen && !isInspectorOpen && (
        <MobileFloatingNav activeSection={activeNav} onNavigate={handleNavigate} />
      )}
    </div>
  );
}
