'use client';

import { ChevronDown, Film } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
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
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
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
  const preferences = useSyncExternalStore(
    subscribePreferences,
    getPreferencesSnapshot,
    getServerPreferencesSnapshot
  );
  const [isUpdatingCatalog, setIsUpdatingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [detailHistory, setDetailHistory] = useState<Movie[]>([]);
  const [playingTarget, setPlayingTarget] = useState<{
    movie: Movie;
    episode?: Episode | null;
  } | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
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
        onOpenSettings={() => setIsSettingsOpen(true)}
        isSettingsOpen={isSettingsOpen}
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

        {/* Overlapping Content Rows / Filtered Grid */}
        <section
          ref={catalogRef}
          id="catalog-section"
          className={`relative z-20 mx-auto max-w-[1800px] pb-3 md:pb-5 ${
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
            <div className="px-4 sm:px-7 md:px-10 lg:px-12 xl:px-14 2xl:px-16">
              <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-3xl font-bold tracking-tight text-white">
                  {gridHeading}
                </h2>

                {activeNav !== 'watchlist' && (
                  <div className="ml-auto flex flex-wrap items-center justify-end gap-2.5">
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

                    {studiosList.length > 0 && (
                      <FilterSelectPill
                        ariaLabel="Studio"
                        value={activeStudio}
                        displayLabel={
                          studiosList.find((s) => s.slug === activeStudio)?.name ?? 'All Studios'
                        }
                        isActive={activeStudio !== 'all'}
                        onChange={handleStudioChange}
                        options={[
                          { value: 'all', label: 'All Studios' },
                          ...studiosList.map((s) => ({ value: s.slug, label: s.name })),
                        ]}
                      />
                    )}

                    {networksList.length > 0 && (
                      <FilterSelectPill
                        ariaLabel="Network"
                        value={activeNetwork}
                        displayLabel={
                          networksList.find((n) => n.slug === activeNetwork)?.name ??
                          'All Networks'
                        }
                        isActive={activeNetwork !== 'all'}
                        onChange={handleNetworkChange}
                        options={[
                          { value: 'all', label: 'All Networks' },
                          ...networksList.map((n) => ({ value: n.slug, label: n.name })),
                        ]}
                      />
                    )}

                    <FilterSelectPill
                      ariaLabel="Streaming Service"
                      value={activeProvider}
                      displayLabel={
                        catalog.availableProviders.find(
                          (p) => p.toLowerCase() === activeProvider
                        ) ?? 'All Services'
                      }
                      isActive={activeProvider !== 'all'}
                      onChange={handleProviderChange}
                      options={[
                        { value: 'all', label: 'All Services' },
                        ...catalog.availableProviders.map((provider) => ({
                          value: provider.toLowerCase(),
                          label: provider,
                        })),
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
          canGoBack={detailHistory.length > 0}
          onBack={handleDetailBack}
          onClose={() => {
            setSelectedMovie(null);
            setDetailHistory([]);
          }}
          onWatch={(m, ep) => {
            setSelectedMovie(null);
            setDetailHistory([]);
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
          defaultSubtitles={preferences.defaultSubtitles}
          defaultQuality={preferences.defaultQuality}
          onClose={() => setPlayingTarget(null)}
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
            onOpenSearch={() => setIsSearchOpen(true)}
          />
        )}
    </div>
  );
}
