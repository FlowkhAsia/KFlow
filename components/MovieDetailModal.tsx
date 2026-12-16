'use client';

import Image from 'next/image';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  LayoutGrid,
  MoreHorizontal,
  Play,
  Plus,
  Star,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  cancelHoverPrefetch,
  fetchMovieCollectionCached,
  fetchMovieDetailCached,
  fetchTvSeasonCached,
  getCachedMovieCollection,
  getCachedMovieDetail,
  getCachedTvSeason,
  prefetchMovieCollection,
  prefetchMovieDetail,
  prefetchTvSeason,
  scheduleHoverPrefetch,
  setCachedMovieDetail,
  setCachedTvSeason,
} from '@/lib/graphql-client';
import type {
  Episode,
  GraphQLTrace,
  Movie,
  MovieCollection,
  MovieSummary,
  ProductionCompany,
  TvSeason,
  VideoAsset,
} from '@/lib/types';
import MovieCard from './MovieCard';
import MovieTitleLogo from './MovieTitleLogo';
import PosterArtwork from './PosterArtwork';

interface MovieDetailModalProps {
  initialMovie: Movie;
  isInWatchlist: boolean;
  watchlistSet?: Set<string>;
  hasCustomStream?: boolean;
  canGoBack?: boolean;
  onBack?: () => void;
  onClose: () => void;
  onWatch: (movie: Movie, episode?: Episode) => void;
  onWatchTrailer?: (movie: Movie, trailer: VideoAsset) => void;
  onToggleWatchlist: (movieId: string) => void;
  onSelectMovieById: (movieId: string, seedMovie?: Movie) => void;
  onSelectProductionCompany?: (company: ProductionCompany) => void;
  onPrefetchProductionCompany?: (company: ProductionCompany) => void;
  onTrace?: (trace: GraphQLTrace) => void;
}

function similarToSeedMovie(sim: MovieSummary): Movie {
  return {
    id: sim.id,
    tmdbId: sim.tmdbId,
    mediaType: sim.mediaType,
    seasonsCount: sim.seasonsCount ?? null,
    episodesCount: null,
    seasons: null,
    initialSeason: null,
    title: sim.title,
    tagline: '',
    overview: '',
    releaseDate: sim.releaseYear ? `${sim.releaseYear}` : '',
    releaseYear: sim.releaseYear,
    runtimeMinutes: sim.runtimeMinutes,
    voteAverage: sim.voteAverage,
    voteCount: 0,
    popularity: 0,
    certification: sim.mediaType === 'SERIES' ? 'TV-MA' : 'PG-13',
    director: sim.director,
    cinematographer: '',
    language: 'en',
    quality: '4K HDR10',
    budget: null,
    collectionId: null,
    collectionName: null,
    productionCompanies: [],
    posterUrl: sim.posterUrl,
    cleanPosterUrl: sim.posterUrl,
    backdropUrl: null,
    logoUrl: null,
    posterTheme: sim.posterTheme,
    genres: sim.genres ?? [],
    cast: [],
    watchAvailability: {
      region: 'ALL',
      link: '',
      flatrate: (sim.primaryProviders ?? []).map((name, idx) => ({
        providerId: idx + 1,
        providerName: name,
        tier: 'FLATRATE' as const,
        shortCode: name.slice(0, 3).toUpperCase(),
      })),
      rent: [],
      buy: [],
    },
    videos: [],
    similar: [],
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function formatRuntimeFull(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '—';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

function formatLanguageName(code: string): string {
  const trimmed = code.trim();
  if (!trimmed) return 'English';
  try {
    const displayNames = new Intl.DisplayNames(['en'], { type: 'language' });
    return displayNames.of(trimmed.toLowerCase()) ?? trimmed;
  } catch {
    return trimmed;
  }
}

function formatReleaseDateShort(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) return dateStr || 'TBA';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function formatCurrencyUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

function DetailScrollRow({
  id,
  title,
  subtitle,
  headerNode,
  itemCount,
  resetKey,
  children,
}: {
  id?: string;
  title: string;
  subtitle?: string;
  headerNode?: React.ReactNode;
  itemCount: number;
  resetKey?: string | number;
  children: React.ReactNode;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [scrollState, setScrollState] = useState({
    canLeft: false,
    canRight: false,
  });

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const updateMetrics = () => {
      const { scrollLeft, scrollWidth, clientWidth } = el;
      const maxScroll = Math.max(0, scrollWidth - clientWidth);
      setScrollState({
        canLeft: scrollLeft > 8,
        canRight: scrollLeft < maxScroll - 8,
      });
    };

    updateMetrics();
    el.addEventListener('scroll', updateMetrics, { passive: true });
    const ro = new ResizeObserver(updateMetrics);
    ro.observe(el);

    return () => {
      el.removeEventListener('scroll', updateMetrics);
      ro.disconnect();
    };
  }, [itemCount, resetKey]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || resetKey === undefined) return;
    el.scrollTo({ left: 0, behavior: 'auto' });
  }, [resetKey]);

  const scrollRow = (direction: 'left' | 'right') => {
    const el = scrollerRef.current;
    if (!el) return;
    const gap = Number.parseFloat(window.getComputedStyle(el).columnGap) || 16;
    const distance = Math.max(200, el.clientWidth - 4 + gap);
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  return (
    <section id={id} className="group/row">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full min-w-0">
          {headerNode ?? (
            <h2 className="font-display text-xl font-semibold tracking-tight text-white">
              {title}
            </h2>
          )}
          {subtitle && (
            <p className="mt-1 text-xs text-[#8E8E93] sm:text-sm">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="relative mt-5">
        {scrollState.canLeft && (
          <button
            type="button"
            onClick={() => scrollRow('left')}
            aria-label={`Scroll ${title} left`}
            className="group/btn absolute inset-y-0 z-30 hidden items-center justify-center text-white/75 opacity-0 transition-all duration-150 hover:text-white group-hover/row:opacity-100 focus-visible:opacity-100 md:flex md:-left-10 md:w-10 lg:-left-12 lg:w-12 xl:-left-14 xl:w-14 2xl:-left-16 2xl:w-16"
          >
            <ChevronLeft
              className="h-8 w-8 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] transition-transform duration-150 group-hover/btn:scale-125 group-active/btn:scale-95"
              strokeWidth={2.2}
              aria-hidden="true"
            />
          </button>
        )}

        <div
          ref={scrollerRef}
          className="scrollbar-hide -mx-[2px] flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-smooth scroll-px-[2px] px-[2px] py-1.5 pb-2 sm:gap-3 md:gap-3.5 lg:gap-4"
        >
          {children}
        </div>

        {scrollState.canRight && (
          <button
            type="button"
            onClick={() => scrollRow('right')}
            aria-label={`Scroll ${title} right`}
            className="group/btn absolute inset-y-0 z-30 hidden items-center justify-center text-white/75 opacity-0 transition-all duration-150 hover:text-white group-hover/row:opacity-100 focus-visible:opacity-100 md:flex md:-right-10 md:w-10 lg:-right-12 lg:w-12 xl:-right-14 xl:w-14 2xl:-right-16 2xl:w-16"
          >
            <ChevronRight
              className="h-8 w-8 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] transition-transform duration-150 group-hover/btn:scale-125 group-active/btn:scale-95"
              strokeWidth={2.2}
              aria-hidden="true"
            />
          </button>
        )}
      </div>
    </section>
  );
}

function CollectionModalDialog({
  title,
  overview,
  parts,
  isLoading,
  collectionSort,
  onChangeSort,
  currentMovie,
  watchlistSet,
  isCurrentInWatchlist,
  onSelectMovie,
  onPlayMovie,
  onToggleWatchlist,
  onClose,
}: {
  title: string;
  overview?: string;
  parts: MovieSummary[];
  isLoading: boolean;
  collectionSort: 'RELEASE_DATE' | 'RATING';
  onChangeSort: (sort: 'RELEASE_DATE' | 'RATING') => void;
  currentMovie: Movie;
  watchlistSet?: Set<string>;
  isCurrentInWatchlist: boolean;
  onSelectMovie: (partMovie: Movie) => void;
  onPlayMovie: (partMovie: Movie) => void;
  onToggleWatchlist: (movieId: string) => void;
  onClose: () => void;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [scrollState, setScrollState] = useState({
    canLeft: false,
    canRight: false,
    page: 0,
    totalPages: 1,
  });

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const updateMetrics = () => {
      const { scrollLeft, scrollWidth, clientWidth } = el;
      const maxScroll = Math.max(0, scrollWidth - clientWidth);
      const totalPages =
        maxScroll <= 8
          ? 1
          : Math.max(1, Math.ceil((scrollWidth - 4) / Math.max(clientWidth - 4, 1)));
      const page =
        maxScroll <= 4
          ? 0
          : Math.min(totalPages - 1, Math.round((scrollLeft / maxScroll) * (totalPages - 1)));

      setScrollState({
        canLeft: scrollLeft > 8,
        canRight: scrollLeft < maxScroll - 8,
        page,
        totalPages,
      });
    };

    updateMetrics();
    el.addEventListener('scroll', updateMetrics, { passive: true });
    const ro = new ResizeObserver(updateMetrics);
    ro.observe(el);

    return () => {
      el.removeEventListener('scroll', updateMetrics);
      ro.disconnect();
    };
  }, [parts.length, collectionSort, isLoading]);

  const scrollRow = (direction: 'left' | 'right') => {
    const el = scrollerRef.current;
    if (!el) return;
    const gap = Number.parseFloat(window.getComputedStyle(el).columnGap) || 14;
    const distance = Math.max(200, el.clientWidth - 4 + gap);
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-3 backdrop-blur-xl sm:p-6"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="group/row relative w-full max-w-[920px] overflow-hidden rounded-3xl bg-[#161618]/92 p-5 text-white ring-1 ring-inset ring-white/12 shadow-[0_32px_90px_rgba(0,0,0,0.85)] backdrop-blur-2xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
              {title}
            </h3>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-[13px]">
                <span className="font-medium text-white/55">
                  {isLoading
                    ? 'Loading…'
                    : `${parts.length} ${parts.length === 1 ? 'Movie' : 'Movies'}`}
                </span>
                <span className="ml-1 text-white/50">Sort by:</span>
                <button
                  type="button"
                  onClick={() => {
                    onChangeSort('RELEASE_DATE');
                    scrollerRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    collectionSort === 'RELEASE_DATE'
                      ? 'bg-white/16 text-white ring-1 ring-inset ring-white/15'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  Release Date
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeSort('RATING');
                    scrollerRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    collectionSort === 'RATING'
                      ? 'bg-white/16 text-white ring-1 ring-inset ring-white/15'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  Rating
                </button>
              </div>

              {scrollState.totalPages > 1 && (
                <div
                  aria-hidden="true"
                  className="hidden items-center gap-1 opacity-0 transition-opacity duration-200 group-hover/row:opacity-100 md:flex"
                >
                  {Array.from({ length: scrollState.totalPages }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-[2px] w-4 transition-colors ${
                        idx === scrollState.page ? 'bg-[#E5E5E5]' : 'bg-white/25'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close collection"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/12 text-white/80 transition-colors hover:bg-white/22 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {overview && (
          <p className="mt-3 max-w-3xl text-xs leading-relaxed text-white/65 line-clamp-2 sm:text-[13px]">
            {overview}
          </p>
        )}

        <div className="relative -mx-5 mt-3 sm:-mx-7">
          {isLoading && parts.length === 0 ? (
            <div className="mx-[18px] flex gap-2.5 overflow-hidden px-[2px] py-2 sm:mx-[26px] sm:gap-3 md:gap-3.5">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="aspect-[2/3] w-[42%] shrink-0 animate-pulse rounded-xl bg-white/[0.08] sm:w-[calc((100%-40px)/4)] md:w-[calc((100%-60px)/5)]"
                />
              ))}
            </div>
          ) : parts.length > 0 ? (
            <>
              {scrollState.canLeft && (
                <button
                  type="button"
                  onClick={() => scrollRow('left')}
                  aria-label={`Scroll ${title} left`}
                  className="group/btn absolute inset-y-0 left-0 z-30 hidden w-9 items-center justify-center bg-gradient-to-r from-[#161618]/95 via-[#161618]/55 to-transparent text-white/80 opacity-0 transition-all duration-150 hover:text-white group-hover/row:opacity-100 focus-visible:opacity-100 md:flex md:w-10"
                >
                  <ChevronLeft
                    className="h-8 w-8 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] transition-transform duration-150 group-hover/btn:scale-125 group-active/btn:scale-95"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </button>
              )}

              <div
                ref={scrollerRef}
                className="scrollbar-hide mx-[18px] flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-smooth scroll-px-[2px] px-[2px] py-2 sm:mx-[26px] sm:gap-3 md:gap-3.5"
              >
                {parts.map((part) => {
                  const partMovie =
                    part.id === currentMovie.id ? currentMovie : similarToSeedMovie(part);
                  const partInWatchlist = watchlistSet
                    ? watchlistSet.has(part.id)
                    : part.id === currentMovie.id
                      ? isCurrentInWatchlist
                      : false;

                  return (
                    <div
                      key={part.id}
                      onMouseEnter={() =>
                        scheduleHoverPrefetch(`detail-${part.id}`, () =>
                          prefetchMovieDetail(part.id)
                        )
                      }
                      onMouseLeave={() => cancelHoverPrefetch(`detail-${part.id}`)}
                      onFocus={() =>
                        scheduleHoverPrefetch(`detail-${part.id}`, () =>
                          prefetchMovieDetail(part.id)
                        )
                      }
                      onBlur={() => cancelHoverPrefetch(`detail-${part.id}`)}
                      onTouchStart={() => prefetchMovieDetail(part.id)}
                      className="w-[42%] shrink-0 snap-start sm:w-[calc((100%-40px)/4)] md:w-[calc((100%-60px)/5)]"
                    >
                      <MovieCard
                        movie={partMovie}
                        variant="poster"
                        isInWatchlist={partInWatchlist}
                        onSelect={onSelectMovie}
                        onQuickPlay={onPlayMovie}
                        onToggleWatchlist={onToggleWatchlist}
                      />
                    </div>
                  );
                })}
              </div>

              {scrollState.canRight && (
                <button
                  type="button"
                  onClick={() => scrollRow('right')}
                  aria-label={`Scroll ${title} right`}
                  className="group/btn absolute inset-y-0 right-0 z-30 hidden w-9 items-center justify-center bg-gradient-to-l from-[#161618]/95 via-[#161618]/55 to-transparent text-white/80 opacity-0 transition-all duration-150 hover:text-white group-hover/row:opacity-100 focus-visible:opacity-100 md:flex md:w-10"
                >
                  <ChevronRight
                    className="h-8 w-8 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] transition-transform duration-150 group-hover/btn:scale-125 group-active/btn:scale-95"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </button>
              )}
            </>
          ) : (
            <p className="py-6 text-center text-sm text-white/55">
              Collection titles unavailable.
            </p>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function MovieDetailModal({
  initialMovie,
  isInWatchlist,
  watchlistSet,
  hasCustomStream = false,
  canGoBack = false,
  onBack,
  onClose,
  onWatch,
  onWatchTrailer,
  onToggleWatchlist,
  onSelectMovieById,
  onSelectProductionCompany,
  onPrefetchProductionCompany,
  onTrace,
}: MovieDetailModalProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <motion.div
      ref={scrollContainerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${initialMovie.title} full screen details`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 overflow-y-auto bg-[#141414] text-white"
    >
      {/* Floating Apple TV+ Top Navigation (Back & Close) */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 mx-auto flex max-w-[1800px] items-center justify-between px-4 py-4 sm:px-7 md:px-10 md:py-6 lg:px-12 xl:px-14 2xl:px-16">
        <div>
          {canGoBack && onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to previous title"
              className="pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xl ring-1 ring-inset ring-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-all duration-150 hover:bg-white/20 hover:scale-105 active:scale-95"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xl ring-1 ring-inset ring-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-all duration-150 hover:bg-white/20 hover:scale-105 active:scale-95"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <AnimatePresence
        mode="wait"
        initial={false}
        onExitComplete={() => {
          scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
        }}
      >
        <MovieDetailBody
          key={initialMovie.id}
          initialMovie={initialMovie}
          isInWatchlist={isInWatchlist}
          watchlistSet={watchlistSet}
          hasCustomStream={hasCustomStream}
          onClose={onClose}
          onWatch={onWatch}
          onWatchTrailer={onWatchTrailer}
          onToggleWatchlist={onToggleWatchlist}
          onSelectMovieById={onSelectMovieById}
          onSelectProductionCompany={onSelectProductionCompany}
          onPrefetchProductionCompany={onPrefetchProductionCompany}
          onTrace={onTrace}
        />
      </AnimatePresence>
    </motion.div>
  );
}

function MovieDetailBody({
  initialMovie,
  isInWatchlist,
  watchlistSet,
  hasCustomStream = false,
  onClose,
  onWatch,
  onWatchTrailer,
  onToggleWatchlist,
  onSelectMovieById,
  onSelectProductionCompany,
  onPrefetchProductionCompany,
  onTrace,
}: Omit<MovieDetailModalProps, 'canGoBack' | 'onBack'>) {
  const seasonMenuRef = useRef<HTMLDivElement | null>(null);
  const seasonSheetRef = useRef<HTMLDivElement | null>(null);
  const episodeMenuRef = useRef<HTMLDivElement | null>(null);
  const overviewRef = useRef<HTMLParagraphElement | null>(null);
  const resolvedInitial = getCachedMovieDetail(initialMovie.id) ?? initialMovie;
  const initialMovieRef = useRef<Movie>(resolvedInitial);
  const [movie, setMovie] = useState<Movie>(resolvedInitial);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [expandedOverviewMovieId, setExpandedOverviewMovieId] = useState<string | null>(null);
  const [hasOverviewOverflow, setHasOverviewOverflow] = useState(false);
  const [backdropError, setBackdropError] = useState(false);
  const [failedCast, setFailedCast] = useState<Record<string, boolean>>({});
  const [failedEpisodeStills, setFailedEpisodeStills] = useState<Record<number, boolean>>({});
  const [failedTrailerThumbs, setFailedTrailerThumbs] = useState<Record<string, boolean>>({});
  const [failedCompanyLogos, setFailedCompanyLogos] = useState<Record<string, boolean>>({});
  const [nowTimestamp, setNowTimestamp] = useState<number>(() => Date.now());
  const [selectedSeasonNumber, setSelectedSeasonNumber] = useState<number>(
    resolvedInitial.initialSeason?.seasonNumber ?? resolvedInitial.seasons?.[0]?.seasonNumber ?? 1
  );
  const [seasonCache, setSeasonCache] = useState<Record<number, TvSeason>>(() => {
    const initialMap: Record<number, TvSeason> = {};
    if (resolvedInitial.initialSeason) {
      initialMap[resolvedInitial.initialSeason.seasonNumber] = resolvedInitial.initialSeason;
    }
    for (const s of resolvedInitial.seasons ?? []) {
      const cached = getCachedTvSeason(resolvedInitial.id, s.seasonNumber);
      if (cached) initialMap[s.seasonNumber] = cached;
    }
    return initialMap;
  });
  const [isLoadingSeason, setIsLoadingSeason] = useState(false);
  const [isSeasonMenuOpen, setIsSeasonMenuOpen] = useState(false);
  const [episodeMenu, setEpisodeMenu] = useState<{
    episode: Episode;
    top: number;
    right: number;
  } | null>(null);
  const [isCollectionOpen, setIsCollectionOpen] = useState(false);
  const [collectionData, setCollectionData] = useState<MovieCollection | null>(() =>
    resolvedInitial.collectionId ? getCachedMovieCollection(resolvedInitial.collectionId) : null
  );
  const [isLoadingCollection, setIsLoadingCollection] = useState(false);
  const [collectionSort, setCollectionSort] = useState<'RELEASE_DATE' | 'RATING'>('RELEASE_DATE');
  const isOverviewExpanded = expandedOverviewMovieId === movie.id;

  useEffect(() => {
    const el = overviewRef.current;
    if (!el || isOverviewExpanded) return;

    const measure = () => {
      setHasOverviewOverflow(el.scrollHeight > el.clientHeight + 4);
    };

    const frame = window.requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(el);

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [movie.id, movie.overview, isOverviewExpanded]);

  useEffect(() => {
    let cancelled = false;
    const seed = initialMovieRef.current;
    const alreadyHydrated =
      (seed.cast?.length ?? 0) > 0 &&
      (seed.mediaType !== 'SERIES' ||
        (Boolean(seed.seasons && seed.seasons.length > 0) && Boolean(seed.initialSeason)));

    if (alreadyHydrated) {
      setCachedMovieDetail(seed);
      return;
    }

    async function hydrateMovieDetail() {
      setIsLoadingDetails(true);
      try {
        const { movie: fetchedMovie, trace } = await fetchMovieDetailCached(
          initialMovie.id,
          'GetMovieDetail'
        );
        if (!cancelled && fetchedMovie) {
          setMovie(fetchedMovie);
          const initialSeason = fetchedMovie.initialSeason;
          if (initialSeason) {
            setCachedTvSeason(fetchedMovie.id, initialSeason);
            setSeasonCache((prev) => ({
              ...prev,
              [initialSeason.seasonNumber]: initialSeason,
            }));
            setSelectedSeasonNumber(initialSeason.seasonNumber);
          } else if (fetchedMovie.seasons && fetchedMovie.seasons.length > 0) {
            setSelectedSeasonNumber(fetchedMovie.seasons[0].seasonNumber);
          }
          if (trace) onTrace?.(trace);
        }
      } catch {
        // Keep initial movie details if offline
      } finally {
        if (!cancelled) setIsLoadingDetails(false);
      }
    }

    void hydrateMovieDetail();
    return () => {
      cancelled = true;
    };
  }, [initialMovie.id, onTrace]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isCollectionOpen) {
          setIsCollectionOpen(false);
        } else if (episodeMenu) {
          setEpisodeMenu(null);
        } else if (isSeasonMenuOpen) {
          setIsSeasonMenuOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, isCollectionOpen, isSeasonMenuOpen, episodeMenu]);

  useEffect(() => {
    if (!isSeasonMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        (!seasonMenuRef.current || !seasonMenuRef.current.contains(target)) &&
        (!seasonSheetRef.current || !seasonSheetRef.current.contains(target))
      ) {
        setIsSeasonMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isSeasonMenuOpen]);

  useEffect(() => {
    if (!episodeMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (episodeMenuRef.current && !episodeMenuRef.current.contains(e.target as Node)) {
        setEpisodeMenu(null);
      }
    };
    const handleScroll = () => setEpisodeMenu(null);
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [episodeMenu]);

  const handleOpenCollection = async () => {
    if (!movie.collectionId) {
      document
        .getElementById('detail-related-section')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    setCollectionSort('RELEASE_DATE');
    setIsCollectionOpen(true);

    const cached = getCachedMovieCollection(movie.collectionId);
    if (cached) {
      setCollectionData(cached);
      return;
    }

    setIsLoadingCollection(true);
    try {
      const { collection, trace } = await fetchMovieCollectionCached(
        movie.collectionId,
        'GetMovieCollection'
      );
      if (collection) {
        setCollectionData(collection);
        if (trace) onTrace?.(trace);
      }
    } catch {
      // Leave empty graceful fallback if offline
    } finally {
      setIsLoadingCollection(false);
    }
  };

  const sortedCollectionParts = useMemo(() => {
    const parts = collectionData?.parts ?? [];
    if (collectionSort === 'RATING') {
      return [...parts].sort((a, b) => b.voteAverage - a.voteAverage);
    }
    return [...parts].sort((a, b) => {
      const aDate = a.releaseDate || '9999-12-31';
      const bDate = b.releaseDate || '9999-12-31';
      return aDate.localeCompare(bDate);
    });
  }, [collectionData, collectionSort]);

  const handleSelectSeason = async (seasonNumber: number) => {
    setIsSeasonMenuOpen(false);
    setSelectedSeasonNumber(seasonNumber);

    const existing = seasonCache[seasonNumber] ?? getCachedTvSeason(movie.id, seasonNumber);
    if (existing) {
      if (!seasonCache[seasonNumber]) {
        setSeasonCache((prev) => ({ ...prev, [seasonNumber]: existing }));
      }
      return;
    }

    setIsLoadingSeason(true);
    try {
      const { season, trace } = await fetchTvSeasonCached(
        movie.id,
        seasonNumber,
        'GetTvSeason'
      );
      if (season) {
        setSeasonCache((prev) => ({
          ...prev,
          [seasonNumber]: season,
        }));
        if (trace) onTrace?.(trace);
      }
    } catch {
      // Keep current state on transient error
    } finally {
      setIsLoadingSeason(false);
    }
  };

  const seasonsList = movie.seasons ?? [];
  const uncachedSeasonsToPrefetch: number[] = [];
  if (movie.mediaType === 'SERIES' && seasonsList.length > 1) {
    for (const s of seasonsList) {
      if (s.seasonNumber === selectedSeasonNumber) continue;
      if (!seasonCache[s.seasonNumber] && !getCachedTvSeason(movie.id, s.seasonNumber)) {
        uncachedSeasonsToPrefetch.push(s.seasonNumber);
      }
      if (uncachedSeasonsToPrefetch.length >= 3) break;
    }
  }
  const seasonsPrefetchKey = uncachedSeasonsToPrefetch.join(',');

  useEffect(() => {
    if (!seasonsPrefetchKey) return;
    let cancelled = false;
    const targets = seasonsPrefetchKey
      .split(',')
      .map((n) => Number.parseInt(n, 10))
      .filter((n) => Number.isFinite(n));

    void Promise.all(
      targets.map(async (targetSeason) => {
        try {
          const { season } = await fetchTvSeasonCached(
            movie.id,
            targetSeason,
            'GetTvSeason'
          );
          if (!cancelled && season) {
            setSeasonCache((prev) =>
              prev[targetSeason] ? prev : { ...prev, [targetSeason]: season }
            );
          }
        } catch {
          // Ignore silent prefetch failure
        }
      })
    );

    return () => {
      cancelled = true;
    };
  }, [movie.id, seasonsPrefetchKey]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTimestamp(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const endsAtLabel =
    movie.mediaType !== 'SERIES' && movie.runtimeMinutes > 0
      ? new Date(nowTimestamp + movie.runtimeMinutes * 60_000).toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
        })
      : null;

  const isSeries = movie.mediaType === 'SERIES';
  const seasons = movie.seasons ?? [];
  const activeSeasonSummary =
    seasons.find((s) => s.seasonNumber === selectedSeasonNumber) ?? seasons[0] ?? null;
  const activeSeason =
    seasonCache[selectedSeasonNumber] ??
    (movie.initialSeason?.seasonNumber === selectedSeasonNumber ? movie.initialSeason : null);
  const episodes = activeSeason?.episodes ?? [];
  const durationDisplay = isSeries
    ? `${movie.seasonsCount ?? 1} ${(movie.seasonsCount ?? 1) === 1 ? 'Season' : 'Seasons'}${
        movie.episodesCount ? ` · ${movie.episodesCount} Episodes` : ''
      }`
    : `${movie.runtimeMinutes}m`;
  const trailers = useMemo(() => {
    const seenKeys = new Set<string>();
    return (movie.videos ?? []).filter((v) => {
      if (v.site !== 'YouTube' || !v.key || v.type !== 'Trailer' || seenKeys.has(v.key)) {
        return false;
      }
      seenKeys.add(v.key);
      return true;
    });
  }, [movie.videos]);
  const hasTrailer = trailers.length > 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
    >

      {/* Full-Screen Edge-to-Edge Apple TV+ Cinema Hero */}
      <section className="relative flex min-h-[68vh] w-full items-end overflow-hidden bg-[#141414] md:min-h-[76vh] xl:min-h-[80vh]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[62vh] min-h-[440px] overflow-hidden sm:inset-0 sm:h-full">
          {movie.backdropUrl && !backdropError ? (
            <Image
              src={movie.backdropUrl}
              alt={`${movie.title} cinema backdrop`}
              fill
              priority
              sizes="100vw"
              referrerPolicy="no-referrer"
              onError={() => setBackdropError(true)}
              className="object-cover object-[center_20%] sm:object-center"
            />
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background: `radial-gradient(circle at 72% 30%, ${movie.posterTheme.accent}38 0%, ${movie.posterTheme.bgTo} 55%, #141414 100%)`,
              }}
            />
          )}

          {/* Subtle Top Legibility Scrim + Focused Edge Vignettes & Bottom #141414 Seamless Fade */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/25 to-transparent sm:hidden" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[50%] bg-gradient-to-t from-[#141414] via-[#141414]/45 via-35% to-transparent sm:hidden" />

          <div className="pointer-events-none absolute inset-x-0 top-0 hidden h-28 bg-gradient-to-b from-black/28 to-transparent sm:block" />
          <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-[62%] max-w-[880px] bg-gradient-to-r from-[#141414]/82 via-[#141414]/35 via-42% to-transparent sm:block" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-[44%] bg-gradient-to-t from-[#141414] via-[#141414]/50 via-30% to-transparent sm:block" />
        </div>

        {/* Hero Foreground Container */}
        <div className="relative z-10 mx-auto w-full max-w-[1800px] px-4 pb-10 pt-[35vh] sm:px-7 sm:pb-12 sm:pt-28 md:px-10 md:pb-16 lg:px-12 xl:px-14 2xl:px-16">
          <div className="grid gap-8 lg:grid-cols-[1.35fr_1fr] lg:items-end">
            <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
              <MovieTitleLogo key={movie.id} movie={movie} size="hero" align="responsive-center" />

              {movie.tagline && (
                <p className="mt-2.5 max-w-xl text-sm font-medium italic text-white/85 drop-shadow-[0_1px_8px_rgba(0,0,0,0.65)] sm:text-[15px]">
                  {movie.tagline}
                </p>
              )}

              {/* Apple TV Liquid Glass Action Controls */}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3 sm:mt-6 sm:justify-start">
                <button
                  type="button"
                  onClick={() => onWatch(movie)}
                  className="inline-flex h-12 items-center gap-2.5 rounded-full bg-white px-7 text-[15px] font-semibold tracking-[-0.01em] text-[#0A0A0C] shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-all duration-150 hover:bg-white/92 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap sm:px-8"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>{hasCustomStream ? 'Play' : hasTrailer ? 'Play / Trailer' : 'Play'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleWatchlist(movie.id)}
                  aria-pressed={isInWatchlist}
                  aria-label={isInWatchlist ? 'In My List' : 'Add to My List'}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.14] text-[15px] font-medium text-white backdrop-blur-2xl ring-1 ring-inset ring-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_10px_28px_rgba(0,0,0,0.35)] transition-all duration-150 hover:bg-white/[0.22] hover:ring-white/40 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap shrink-0 sm:w-auto sm:gap-2 sm:px-6"
                >
                  {isInWatchlist ? (
                    <>
                      <Check className="h-5 w-5 text-[#46D369] sm:h-4 sm:w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">In My List</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Add to My List</span>
                    </>
                  )}
                </button>
              </div>

              {/* Genres · Year · Rating · Spec Badges (Below Play Button) */}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 text-[13px] font-medium text-white/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.65)] sm:mt-6 sm:justify-start">
                {(movie.genres ?? []).slice(0, 2).map((g) => (
                  <Fragment key={g.id}>
                    <span>{g.name}</span>
                    <span aria-hidden="true" className="text-white/35">
                      &middot;
                    </span>
                  </Fragment>
                ))}
                <span className="font-mono-tabular">{movie.releaseYear}</span>
                <span aria-hidden="true" className="text-white/35">
                  &middot;
                </span>
                <span className="inline-flex items-center gap-1 font-mono-tabular text-white">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                  {(movie.voteAverage ?? 0).toFixed(1)}
                </span>
                {movie.certification && (
                  <span className="rounded-[4px] border border-white/30 bg-white/[0.06] px-1.5 py-[1px] text-[10px] font-semibold tracking-wider text-white/90">
                    {movie.certification}
                  </span>
                )}
                <span className="rounded-[4px] border border-white/30 bg-white/[0.06] px-1.5 py-[1px] text-[10px] font-semibold tracking-wider text-white/90">
                  4K
                </span>
                <span className="rounded-[4px] border border-white/30 bg-white/[0.06] px-1.5 py-[1px] text-[10px] font-semibold tracking-wider text-white/90">
                  HDR10
                </span>
              </div>

              <div className="relative mt-4 w-full max-w-xl">
                {isLoadingDetails && !movie.overview ? (
                  <div className="space-y-2 py-1" aria-hidden="true">
                    <div className="h-4 w-full animate-pulse rounded bg-white/12" />
                    <div className="h-4 w-4/5 animate-pulse rounded bg-white/10" />
                  </div>
                ) : (
                  <p
                    ref={overviewRef}
                    className={`text-sm leading-[1.6] text-white/95 drop-shadow-[0_1px_8px_rgba(0,0,0,0.65)] md:text-[15px] ${
                      isOverviewExpanded
                        ? ''
                        : 'max-h-[3.2em] overflow-hidden sm:max-h-none sm:overflow-visible'
                    }`}
                  >
                    {movie.overview}
                  </p>
                )}
                {hasOverviewOverflow && !isOverviewExpanded && (
                  <button
                    type="button"
                    onClick={() => setExpandedOverviewMovieId(movie.id)}
                    aria-expanded={false}
                    className="absolute bottom-0 right-0 inline-flex items-center bg-gradient-to-l from-[#141414] via-[#141414]/95 via-65% to-transparent pl-8 text-sm font-semibold leading-[1.6] text-white transition-colors hover:text-white/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:hidden"
                  >
                    <span aria-hidden="true" className="mr-1 text-white/75">
                      &hellip;
                    </span>
                    <span>More</span>
                  </button>
                )}
                {isOverviewExpanded && (
                  <button
                    type="button"
                    onClick={() => setExpandedOverviewMovieId(null)}
                    aria-expanded={true}
                    className="mt-1 inline-flex items-center text-[13px] font-semibold tracking-wide text-white transition-colors hover:text-white/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:hidden"
                  >
                    Less
                  </button>
                )}
              </div>
            </div>

            {/* Right Metadata Summary Card & Production Logos (Apple TV+ Style) */}
            <div className="mx-auto flex w-full max-w-[355px] flex-col sm:mx-0 lg:mb-1 lg:max-w-[355px] lg:justify-self-end">
              <div className="w-full overflow-hidden rounded-2xl bg-gradient-to-b from-white/[0.08] via-white/[0.04] to-white/[0.02] backdrop-blur-md backdrop-saturate-150 ring-1 ring-inset ring-white/[0.22] divide-y divide-white/[0.12] shadow-[0_16px_40px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.22)]">
                <div className="flex items-center justify-between gap-4 px-4 py-[10px] text-[13px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">
                  <span className="shrink-0 text-white/70">Runtime</span>
                  <span className="truncate text-right font-mono-tabular font-medium text-white">
                    {isSeries ? (
                      durationDisplay
                    ) : (
                      <>
                        <span>{formatRuntimeFull(movie.runtimeMinutes)}</span>
                        {endsAtLabel && (
                          <span className="font-normal text-white/65">
                            {' '}
                            &bull; Ends {endsAtLabel}
                          </span>
                        )}
                      </>
                    )}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 px-4 py-[10px] text-[13px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">
                  <span className="shrink-0 text-white/70">Language</span>
                  <span className="truncate text-right font-medium text-white">
                    {formatLanguageName(movie.language ?? 'en')}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 px-4 py-[10px] text-[13px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">
                  <span className="shrink-0 text-white/70">Release Date</span>
                  <span className="truncate text-right font-mono-tabular font-medium text-white">
                    {formatReleaseDateShort(movie.releaseDate ?? '')}
                  </span>
                </div>

                {movie.budget && movie.budget > 0 ? (
                  <div className="flex items-center justify-between gap-4 px-4 py-[10px] text-[13px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">
                    <span className="shrink-0 text-white/70">Budget</span>
                    <span className="truncate text-right font-mono-tabular font-medium text-white">
                      {formatCurrencyUsd(movie.budget)}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-4 px-4 py-[10px] text-[13px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">
                    <span className="shrink-0 text-white/70">
                      {isSeries ? 'Creator' : 'Director'}
                    </span>
                    <span className="truncate text-right font-medium text-white">
                      {movie.director || '—'}
                    </span>
                  </div>
                )}

                {movie.collectionName && (
                  <button
                    type="button"
                    onMouseEnter={() => {
                      const cid = movie.collectionId;
                      if (cid) {
                        scheduleHoverPrefetch(`collection-${cid}`, () =>
                          prefetchMovieCollection(cid)
                        );
                      }
                    }}
                    onMouseLeave={() => {
                      if (movie.collectionId) {
                        cancelHoverPrefetch(`collection-${movie.collectionId}`);
                      }
                    }}
                    onFocus={() => {
                      const cid = movie.collectionId;
                      if (cid) {
                        scheduleHoverPrefetch(`collection-${cid}`, () =>
                          prefetchMovieCollection(cid)
                        );
                      }
                    }}
                    onBlur={() => {
                      if (movie.collectionId) {
                        cancelHoverPrefetch(`collection-${movie.collectionId}`);
                      }
                    }}
                    onTouchStart={() => {
                      if (movie.collectionId) prefetchMovieCollection(movie.collectionId);
                    }}
                    onClick={() => void handleOpenCollection()}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-[10px] text-left text-[13px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)] transition-colors hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/40"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <LayoutGrid
                        className="h-4 w-4 shrink-0 text-white/70"
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-white">
                        {movie.collectionName}
                      </span>
                    </span>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-white/60"
                      aria-hidden="true"
                    />
                  </button>
                )}
              </div>

              {movie.productionCompanies && movie.productionCompanies.length > 0 && (
                <div className="mt-5 flex w-full flex-wrap items-center justify-evenly gap-x-8 gap-y-3 px-2">
                  {movie.productionCompanies.slice(0, 2).map((company) => {
                    const failKey = `${movie.id}-${company.id}`;
                    const showLogo = Boolean(
                      company.logoUrl && !failedCompanyLogos[failKey]
                    );
                    return (
                      <button
                        key={company.id}
                        type="button"
                        onMouseEnter={() =>
                          scheduleHoverPrefetch(`company-${company.id}`, () =>
                            onPrefetchProductionCompany?.(company)
                          )
                        }
                        onMouseLeave={() => cancelHoverPrefetch(`company-${company.id}`)}
                        onFocus={() =>
                          scheduleHoverPrefetch(`company-${company.id}`, () =>
                            onPrefetchProductionCompany?.(company)
                          )
                        }
                        onBlur={() => cancelHoverPrefetch(`company-${company.id}`)}
                        onTouchStart={() => onPrefetchProductionCompany?.(company)}
                        onClick={() => onSelectProductionCompany?.(company)}
                        aria-label={`Browse ${company.name} titles`}
                        title={`Browse ${company.name}`}
                        className="group/company inline-flex cursor-pointer items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                      >
                        {showLogo ? (
                          <Image
                            src={company.logoUrl!}
                            alt={company.name}
                            width={150}
                            height={44}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedCompanyLogos((prev) => ({
                                ...prev,
                                [failKey]: true,
                              }))
                            }
                            className="h-7 w-auto max-w-[140px] object-contain brightness-0 invert opacity-70 group-hover/company:opacity-95 sm:h-8"
                          />
                        ) : (
                          <span className="font-display text-xs font-bold tracking-[0.18em] uppercase text-white/70 group-hover/company:text-white/95">
                            {company.name}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Full-Screen Lower Content Sections */}
      <div className="mx-auto flex max-w-[1800px] flex-col gap-12 px-4 pb-20 pt-4 sm:px-7 md:px-10 lg:px-12 xl:px-14 2xl:px-16">
        {/* Apple TV+ Episodes Section (Series Only) */}
        {isSeries && (isLoadingDetails || isLoadingSeason || episodes.length > 0) && (
          <DetailScrollRow
            title={activeSeasonSummary?.name || `Season ${selectedSeasonNumber}`}
            itemCount={episodes.length > 0 ? episodes.length : 5}
            resetKey={selectedSeasonNumber}
            headerNode={
              <div ref={seasonMenuRef} className="relative flex w-full min-w-0 max-w-full items-center">
                {seasons.length > 1 ? (
                  <>
                    <button
                      type="button"
                      onMouseEnter={() => {
                        const currentIdx = seasons.findIndex(
                          (s) => s.seasonNumber === selectedSeasonNumber
                        );
                        const nextSeason =
                          seasons[currentIdx + 1] ?? seasons[0];
                        if (nextSeason && !seasonCache[nextSeason.seasonNumber]) {
                          scheduleHoverPrefetch(
                            `season-${movie.id}-${nextSeason.seasonNumber}`,
                            () => prefetchTvSeason(movie.id, nextSeason.seasonNumber)
                          );
                        }
                      }}
                      onMouseLeave={() => {
                        const currentIdx = seasons.findIndex(
                          (s) => s.seasonNumber === selectedSeasonNumber
                        );
                        const nextSeason =
                          seasons[currentIdx + 1] ?? seasons[0];
                        if (nextSeason) {
                          cancelHoverPrefetch(
                            `season-${movie.id}-${nextSeason.seasonNumber}`
                          );
                        }
                      }}
                      onClick={() => {
                        setIsSeasonMenuOpen((prev) => !prev);
                      }}
                      aria-expanded={isSeasonMenuOpen}
                      aria-haspopup="listbox"
                      className="group/season inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-lg py-0.5 text-left font-display text-lg font-bold tracking-tight text-white transition-colors hover:text-white/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:text-[22px]"
                    >
                      <span className="min-w-0 truncate">
                        {activeSeasonSummary?.name || `Season ${selectedSeasonNumber}`}
                      </span>
                      <ChevronsUpDown
                        className="h-4 w-4 shrink-0 text-white/75 transition-colors group-hover/season:text-white"
                        aria-hidden="true"
                      />
                    </button>

                    {/* Desktop & Tablet Anchored Popover */}
                    {isSeasonMenuOpen && (
                      <div
                        role="listbox"
                        aria-label="Select season"
                        className="scrollbar-hide hidden sm:block absolute left-0 top-full z-40 mt-2 w-max min-w-[230px] max-w-[min(380px,calc(100vw-3rem))] max-h-[min(340px,55vh)] overflow-y-auto overscroll-contain rounded-2xl bg-[#1E1E22]/95 p-1.5 backdrop-blur-2xl ring-1 ring-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.75)]"
                      >
                        {seasons.map((season) => {
                          const isSelected = season.seasonNumber === selectedSeasonNumber;
                          return (
                            <button
                              key={season.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onMouseEnter={() => {
                                if (!seasonCache[season.seasonNumber]) {
                                  scheduleHoverPrefetch(
                                    `season-${movie.id}-${season.seasonNumber}`,
                                    () => prefetchTvSeason(movie.id, season.seasonNumber)
                                  );
                                }
                              }}
                              onMouseLeave={() =>
                                cancelHoverPrefetch(
                                  `season-${movie.id}-${season.seasonNumber}`
                                )
                              }
                              onClick={() => void handleSelectSeason(season.seasonNumber)}
                              className={`flex w-full items-start justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors ${
                                isSelected
                                  ? 'bg-white/14 font-semibold text-white'
                                  : 'text-[#E5E5EA] hover:bg-white/10'
                              }`}
                            >
                              <span className="min-w-0 flex-1 break-words leading-snug line-clamp-2">
                                {season.name}
                              </span>
                              <span className="mt-0.5 flex shrink-0 items-center gap-2 text-xs text-[#8E8E93] font-mono-tabular whitespace-nowrap">
                                <span>{season.episodeCount} ep</span>
                                {isSelected && (
                                  <Check className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Mobile Apple TV–Style Season Picker Sheet */}
                    {isSeasonMenuOpen &&
                      typeof document !== 'undefined' &&
                      createPortal(
                        <div
                          className="fixed inset-0 z-[75] flex items-end bg-black/70 backdrop-blur-sm sm:hidden"
                          onClick={() => setIsSeasonMenuOpen(false)}
                        >
                          <div
                            ref={seasonSheetRef}
                            role="listbox"
                            aria-label="Select season"
                            onClick={(e) => e.stopPropagation()}
                            className="w-full overflow-hidden rounded-t-3xl bg-[#1C1C1E]/98 ring-1 ring-white/15 backdrop-blur-2xl shadow-[0_-20px_60px_rgba(0,0,0,0.85)]"
                          >
                            <div className="flex justify-center pt-2.5 pb-1">
                              <span className="h-1 w-9 rounded-full bg-white/25" aria-hidden="true" />
                            </div>
                            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 pb-3 pt-1">
                              <div className="min-w-0">
                                <p className="font-display text-base font-bold tracking-tight text-white">
                                  Seasons
                                </p>
                                <p className="text-xs text-[#8E8E93]">
                                  {seasons.length} available
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setIsSeasonMenuOpen(false)}
                                aria-label="Close season selector"
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/12 text-white/85 transition-colors hover:bg-white/20 hover:text-white"
                              >
                                <X className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                            <div className="scrollbar-hide max-h-[min(60svh,440px)] space-y-1 overflow-y-auto overscroll-contain px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2">
                              {seasons.map((season) => {
                                const isSelected = season.seasonNumber === selectedSeasonNumber;
                                return (
                                  <button
                                    key={season.id}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    onClick={() => void handleSelectSeason(season.seasonNumber)}
                                    className={`flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors ${
                                      isSelected
                                        ? 'bg-white/14 font-semibold text-white ring-1 ring-inset ring-white/15'
                                        : 'text-[#E5E5EA] active:bg-white/12'
                                    }`}
                                  >
                                    <span className="min-w-0 flex-1 break-words text-[15px] leading-snug">
                                      {season.name}
                                    </span>
                                    <span className="flex shrink-0 items-center gap-2 text-xs text-[#8E8E93] font-mono-tabular whitespace-nowrap">
                                      <span>{season.episodeCount} ep</span>
                                      {isSelected && (
                                        <Check
                                          className="h-4 w-4 text-white"
                                          aria-hidden="true"
                                        />
                                      )}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>,
                        document.body
                      )}
                  </>
                ) : (
                  <h2 className="max-w-full truncate font-display text-lg font-bold tracking-tight text-white sm:text-[22px]">
                    {activeSeasonSummary?.name || 'Season 1'}
                  </h2>
                )}
              </div>
            }
          >
            {isLoadingSeason || (isLoadingDetails && episodes.length === 0)
              ? Array.from({ length: 5 }).map((_, idx) => (
                  <div
                    key={`ep-skeleton-${idx}`}
                    className="aspect-[4/3] w-[82%] shrink-0 snap-start animate-pulse rounded-xl bg-white/[0.08] sm:w-[calc((100%-13px)/2)] md:w-[calc((100%-29px)/3)] lg:w-[calc((100%-49px)/4)] xl:w-[calc((100%-65px)/5)]"
                  />
                ))
              : episodes.map((ep, idx) => {
                  const stillSrc =
                    !failedEpisodeStills[ep.id] && (ep.stillUrl || movie.backdropUrl)
                      ? ep.stillUrl || movie.backdropUrl
                      : null;
                  const runtimeText = `${ep.runtimeMinutes ?? movie.runtimeMinutes}m`;

                  return (
                    <div
                      key={ep.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onWatch(movie, ep)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onWatch(movie, ep);
                        }
                      }}
                      className="group/ep relative flex aspect-[4/3] w-[82%] shrink-0 snap-start cursor-pointer flex-col justify-end overflow-hidden rounded-xl bg-[#1C1C1E] text-left after:pointer-events-none after:absolute after:inset-0 after:z-20 after:rounded-xl after:ring-1 after:ring-inset after:ring-white/12 after:transition-colors after:duration-150 hover:after:ring-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:w-[calc((100%-13px)/2)] md:w-[calc((100%-29px)/3)] lg:w-[calc((100%-49px)/4)] xl:w-[calc((100%-65px)/5)]"
                    >
                      {stillSrc ? (
                        <Image
                          src={stillSrc}
                          alt={`${movie.title} — ${ep.name}`}
                          fill
                          priority={idx < 5}
                          loading={idx < 5 ? undefined : idx < 15 ? 'eager' : 'lazy'}
                          sizes="(max-width: 640px) 82vw, (max-width: 1024px) 34vw, 22vw"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedEpisodeStills((prev) => ({ ...prev, [ep.id]: true }))
                          }
                          className="object-cover object-center"
                        />
                      ) : (
                        <div
                          className="absolute inset-0 flex items-center justify-center"
                          style={{
                            background: `radial-gradient(circle at 70% 35%, ${movie.posterTheme.accent}35 0%, ${movie.posterTheme.bgTo} 55%, #18181B 100%)`,
                          }}
                        />
                      )}

                      {/* Smooth Apple TV+ Frosted Blur + Gradient Overlay on Bottom Half */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-[64%] backdrop-blur-md"
                        style={{
                          WebkitMaskImage:
                            'linear-gradient(to bottom, transparent 0%, black 42%, black 100%)',
                          maskImage:
                            'linear-gradient(to bottom, transparent 0%, black 42%, black 100%)',
                        }}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 z-[6] bg-gradient-to-t from-black/92 via-black/55 via-45% to-transparent"
                      />

                      {/* Episode Info & Bottom Controls Overlaid cleanly */}
                      <div className="relative z-10 flex w-full flex-col p-3.5 sm:p-4">
                        <span className="text-[10px] font-semibold tracking-wider uppercase text-white/65 font-mono-tabular">
                          Episode {ep.episodeNumber}
                        </span>

                        <h3 className="mt-0.5 w-full text-[14px] font-bold leading-snug text-white line-clamp-1 sm:text-[15px]">
                          {ep.name}
                        </h3>

                        <p className="mt-1 text-[12px] leading-[1.35] text-white/75 line-clamp-2">
                          {ep.overview || 'Episode synopsis unavailable.'}
                        </p>

                        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs font-medium text-white/80 font-mono-tabular">
                          <span className="inline-flex items-center gap-1.5">
                            {ep.episodeNumber === 1 && (
                              <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                            )}
                            <span>{runtimeText}</span>
                          </span>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (episodeMenu?.episode.id === ep.id) {
                                setEpisodeMenu(null);
                                return;
                              }
                              const rect = e.currentTarget.getBoundingClientRect();
                              setEpisodeMenu({
                                episode: ep,
                                top: rect.bottom + 8,
                                right: Math.max(12, window.innerWidth - rect.right),
                              });
                            }}
                            aria-label={`More options for ${ep.name}`}
                            aria-expanded={episodeMenu?.episode.id === ep.id}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                          >
                            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
          </DetailScrollRow>
        )}

        {episodeMenu &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={episodeMenuRef}
              style={{
                top: episodeMenu.top,
                right: episodeMenu.right,
              }}
              onClick={(e) => e.stopPropagation()}
              className="fixed z-[70] w-48 overflow-hidden rounded-xl border border-white/15 bg-[#1C1C1E]/95 p-1 text-left shadow-2xl backdrop-blur-xl"
            >
              <button
                type="button"
                onClick={() => {
                  const targetEp = episodeMenu.episode;
                  setEpisodeMenu(null);
                  onWatch(movie, targetEp);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-white/12"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>Play Episode {episodeMenu.episode.episodeNumber}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEpisodeMenu(null);
                  onToggleWatchlist(movie.id);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-white/12"
              >
                {isInWatchlist ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#46D369]" aria-hidden="true" />
                    <span>In My List</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add to My List</span>
                  </>
                )}
              </button>
            </div>,
            document.body
          )}

        {/* Trailers Row (All YouTube Trailers, Teasers & Featurettes Above Cast & Crew) */}
        {trailers.length > 0 ? (
          <DetailScrollRow
            id="detail-trailers-section"
            title="Trailers"
            itemCount={trailers.length}
            resetKey={movie.id}
          >
            {trailers.map((video, idx) => {
              const thumbKey = `${movie.id}-${video.key}`;
              const thumbSrc = !failedTrailerThumbs[thumbKey]
                ? `https://i.ytimg.com/vi/${encodeURIComponent(video.key)}/hqdefault.jpg`
                : movie.backdropUrl;
              return (
                <button
                  key={video.id || video.key}
                  type="button"
                  onClick={() =>
                    onWatchTrailer ? onWatchTrailer(movie, video) : onWatch(movie)
                  }
                  aria-label={`Play ${video.name}`}
                  className="group/trailer flex w-[78%] shrink-0 snap-start cursor-pointer flex-col text-left touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:w-[calc((100%-13px)/2)] md:w-[calc((100%-29px)/3)] lg:w-[calc((100%-49px)/4)]"
                >
                  <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#1C1C1E] after:pointer-events-none after:absolute after:inset-0 after:z-20 after:rounded-xl after:ring-1 after:ring-inset after:ring-white/12 after:transition-colors after:duration-150 group-hover/trailer:after:ring-white/35">
                    {thumbSrc ? (
                      <Image
                        src={thumbSrc}
                        alt={video.name}
                        fill
                        priority={idx < 4}
                        loading={idx < 4 ? undefined : 'lazy'}
                        sizes="(max-width: 640px) 78vw, (max-width: 1024px) 34vw, 25vw"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedTrailerThumbs((prev) => ({
                            ...prev,
                            [thumbKey]: true,
                          }))
                        }
                        className="object-cover object-center"
                      />
                    ) : (
                      <div
                        className="h-full w-full"
                        style={{
                          background: `radial-gradient(circle at 65% 35%, ${movie.posterTheme.accent}35 0%, ${movie.posterTheme.bgTo} 55%, #18181B 100%)`,
                        }}
                      />
                    )}
                  </div>
                  <p className="mt-2 w-full truncate text-[13px] font-semibold text-white/95 transition-colors group-hover/trailer:text-white sm:text-sm">
                    {video.name}
                  </p>
                </button>
              );
            })}
          </DetailScrollRow>
        ) : isLoadingDetails ? (
          <section id="detail-trailers-section" aria-hidden="true">
            <div className="h-6 w-24 animate-pulse rounded bg-white/12" />
            <div className="mt-5 flex gap-3 overflow-hidden">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="aspect-video w-[78%] shrink-0 animate-pulse rounded-xl bg-white/[0.08] sm:w-[calc((100%-13px)/2)] md:w-[calc((100%-29px)/3)] lg:w-[calc((100%-49px)/4)]"
                />
              ))}
            </div>
          </section>
        ) : null}

        {/* Cast & Crew Row (Rectangular Portrait Cards with TMDB Photos + Arrows) */}
        {(movie.cast?.length ?? 0) > 0 && (
          <DetailScrollRow title="Cast & Crew" itemCount={movie.cast?.length ?? 0}>
            {(movie.cast ?? []).map((member) => {
              const castKey = `${member.id}-${member.name}`;
              const showPhoto = Boolean(member.profileUrl && !failedCast[castKey]);
              return (
                <div
                  key={castKey}
                  className="flex w-28 shrink-0 snap-start flex-col text-left sm:w-32 lg:w-36"
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-gradient-to-br from-[#2C2C2E] to-[#18181A] after:pointer-events-none after:absolute after:inset-0 after:rounded-xl after:ring-1 after:ring-inset after:ring-white/12">
                    {showPhoto ? (
                      <Image
                        src={member.profileUrl!}
                        alt={member.name}
                        fill
                        sizes="128px"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedCast((prev) => ({ ...prev, [castKey]: true }))
                        }
                        className="object-cover object-top"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-display text-lg font-bold text-white/75">
                        {getInitials(member.name)}
                      </div>
                    )}
                  </div>
                  <p className="mt-2 w-full text-xs font-semibold text-white truncate sm:text-[13px]">
                    {member.name}
                  </p>
                  <p className="mt-0.5 w-full text-[11px] text-[#8E8E93] truncate">
                    {member.character}
                  </p>
                </div>
              );
            })}
          </DetailScrollRow>
        )}

        {/* Related / More Like This Row (TMDB Recommendations + Standard Poster Size + Arrows) */}
        {(movie.similar?.length ?? 0) > 0 ? (
          <DetailScrollRow
            id="detail-related-section"
            title="Related"
            subtitle={`If you liked ${movie.title}, you might also like…`}
            itemCount={movie.similar?.length ?? 0}
          >
            {(movie.similar ?? []).map((sim) => (
              <button
                key={sim.id}
                type="button"
                onMouseEnter={() =>
                  scheduleHoverPrefetch(`detail-${sim.id}`, () =>
                    prefetchMovieDetail(sim.id)
                  )
                }
                onMouseLeave={() => cancelHoverPrefetch(`detail-${sim.id}`)}
                onFocus={() =>
                  scheduleHoverPrefetch(`detail-${sim.id}`, () =>
                    prefetchMovieDetail(sim.id)
                  )
                }
                onBlur={() => cancelHoverPrefetch(`detail-${sim.id}`)}
                onTouchStart={() => prefetchMovieDetail(sim.id)}
                onClick={() => onSelectMovieById(sim.id, similarToSeedMovie(sim))}
                aria-label={sim.title}
                title={sim.title}
                className="group relative aspect-[2/3] w-[42%] shrink-0 snap-start overflow-hidden rounded-xl bg-[#181818] text-left touch-manipulation after:pointer-events-none after:absolute after:inset-0 after:z-20 after:rounded-xl after:ring-1 after:ring-inset after:ring-white/12 after:transition-colors after:duration-150 hover:after:ring-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:w-[calc((100%-37px)/4)] md:w-[calc((100%-57px)/5)] lg:w-[calc((100%-81px)/6)] xl:w-[calc((100%-97px)/7)] 2xl:w-[calc((100%-113px)/8)]"
              >
                <PosterArtwork
                  title={sim.title}
                  director={sim.director}
                  releaseYear={sim.releaseYear}
                  posterUrl={sim.posterUrl}
                  posterTheme={sim.posterTheme}
                />
              </button>
            ))}
          </DetailScrollRow>
        ) : isLoadingDetails ? (
          <section id="detail-related-section" aria-hidden="true">
            <div className="h-6 w-28 animate-pulse rounded bg-white/12" />
            <div className="mt-5 flex gap-3 overflow-hidden">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <div
                  key={idx}
                  className="aspect-[2/3] w-[42%] shrink-0 animate-pulse rounded-xl bg-white/[0.08] sm:w-[calc((100%-37px)/4)] md:w-[calc((100%-57px)/5)] lg:w-[calc((100%-81px)/6)]"
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isCollectionOpen && (
              <CollectionModalDialog
                title={collectionData?.name || movie.collectionName || 'Collection'}
                overview={collectionData?.overview}
                parts={sortedCollectionParts}
                isLoading={isLoadingCollection}
                collectionSort={collectionSort}
                onChangeSort={setCollectionSort}
                currentMovie={movie}
                watchlistSet={watchlistSet}
                isCurrentInWatchlist={isInWatchlist}
                onSelectMovie={(partMovie) => {
                  setIsCollectionOpen(false);
                  if (partMovie.id !== movie.id) {
                    onSelectMovieById(partMovie.id, partMovie);
                  }
                }}
                onPlayMovie={(partMovie) => {
                  setIsCollectionOpen(false);
                  onWatch(partMovie);
                }}
                onToggleWatchlist={onToggleWatchlist}
                onClose={() => setIsCollectionOpen(false)}
              />
            )}
          </AnimatePresence>,
          document.body
        )}
    </motion.div>
  );
}
