'use client';

import { Bookmark, Check, Clock, Loader2, Play, Search, Star, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CLIENT_SEARCH_QUERY, runGraphQLRequest } from '@/lib/graphql-client';
import type { GraphQLTrace, Movie } from '@/lib/types';
import PosterArtwork from './PosterArtwork';

type SearchMediaTab = 'ALL' | 'MOVIE' | 'SERIES';

const RECENT_SEARCHES_KEY = 'kflow_recent_searches';
const MAX_RECENT_SEARCHES = 5;
const QUICK_GENRE_CHIPS = [
  'Action',
  'Sci-Fi',
  'Thriller',
  'Horror',
  'Animation',
  'Comedy',
  'Drama',
];

function readRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, MAX_RECENT_SEARCHES)
      : [];
  } catch {
    return [];
  }
}

function writeRecentSearches(items: string[]): void {
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

interface SearchModalProps {
  initialMovies: Movie[];
  watchlistSet: Set<string>;
  onClose: () => void;
  onSelectMovie: (movie: Movie) => void;
  onPlayMovie: (movie: Movie) => void;
  onToggleWatchlist: (movieId: string) => void;
  onTrace?: (trace: GraphQLTrace) => void;
}

export default function SearchModal({
  initialMovies,
  watchlistSet,
  onClose,
  onSelectMovie,
  onPlayMovie,
  onToggleWatchlist,
  onTrace,
}: SearchModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const requestSeqRef = useRef(0);

  const [queryText, setQueryText] = useState('');
  const [mediaTab, setMediaTab] = useState<SearchMediaTab>('ALL');
  const [searchState, setSearchState] = useState<{
    query: string;
    tab: SearchMediaTab;
    items: Movie[];
  }>({ query: '', tab: 'ALL', items: [] });
  const [isSearching, setIsSearching] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readRecentSearches());
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);

  const trimmedQuery = queryText.trim();

  useEffect(() => {
    inputRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (!trimmedQuery || trimmedQuery.length < 2) {
      return;
    }

    const controller = new AbortController();
    const requestId = ++requestSeqRef.current;
    const requestedQuery = trimmedQuery;
    const requestedTab = mediaTab;

    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const { data, trace } = await runGraphQLRequest<{ search: Movie[] }>(
          CLIENT_SEARCH_QUERY,
          { query: requestedQuery, mediaType: requestedTab, region: 'ALL' },
          'SearchCatalog',
          controller.signal
        );
        if (controller.signal.aborted || requestSeqRef.current !== requestId) return;
        setSearchState({
          query: requestedQuery,
          tab: requestedTab,
          items: data.search ?? [],
        });
        onTrace?.(trace);
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          requestSeqRef.current !== requestId
        ) {
          return;
        }
        const lower = requestedQuery.toLowerCase();
        const fallback = initialMovies.filter((m) => {
          if (requestedTab !== 'ALL' && m.mediaType !== requestedTab) return false;
          return (
            m.title.toLowerCase().includes(lower) ||
            m.director.toLowerCase().includes(lower) ||
            m.genres.some((g) => g.name.toLowerCase().includes(lower))
          );
        });
        setSearchState({
          query: requestedQuery,
          tab: requestedTab,
          items: fallback,
        });
      } finally {
        if (!controller.signal.aborted && requestSeqRef.current === requestId) {
          setIsSearching(false);
        }
      }
    }, 260);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [trimmedQuery, mediaTab, initialMovies, onTrace]);

  const localFilteredPreview = useMemo(() => {
    if (!trimmedQuery) {
      return initialMovies
        .filter((m) => mediaTab === 'ALL' || m.mediaType === mediaTab)
        .slice(0, 6);
    }
    const lower = trimmedQuery.toLowerCase();
    return initialMovies.filter((m) => {
      if (mediaTab !== 'ALL' && m.mediaType !== mediaTab) return false;
      return (
        m.title.toLowerCase().includes(lower) ||
        m.director.toLowerCase().includes(lower) ||
        m.genres.some((g) => g.name.toLowerCase().includes(lower))
      );
    });
  }, [trimmedQuery, mediaTab, initialMovies]);

  const hasExactRemoteMatch =
    Boolean(trimmedQuery) &&
    searchState.query === trimmedQuery &&
    searchState.tab === mediaTab;

  const results = useMemo(() => {
    if (!trimmedQuery) return localFilteredPreview;
    if (hasExactRemoteMatch) return searchState.items;
    return localFilteredPreview;
  }, [trimmedQuery, hasExactRemoteMatch, searchState.items, localFilteredPreview]);

  const showSkeleton = Boolean(trimmedQuery) && isSearching && !hasExactRemoteMatch && results.length === 0;

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [
      clean,
      ...recentSearches.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
    ].slice(0, MAX_RECENT_SEARCHES);
    setRecentSearches(next);
    writeRecentSearches(next);
  };

  const handleClearRecent = () => {
    setRecentSearches([]);
    writeRecentSearches([]);
  };

  const handleOpenMovie = (movie: Movie) => {
    if (trimmedQuery) saveRecentSearch(trimmedQuery);
    onClose();
    onSelectMovie(movie);
  };

  const handlePlay = (movie: Movie) => {
    if (trimmedQuery) saveRecentSearch(trimmedQuery);
    onClose();
    onPlayMovie(movie);
  };

  const handleQueryChange = (nextValue: string) => {
    setQueryText(nextValue);
    setHighlightedIndex(-1);
    if (nextValue.trim().length < 2) {
      requestSeqRef.current += 1;
      setIsSearching(false);
    }
  };

  const handleTabChange = (nextTab: SearchMediaTab) => {
    setMediaTab(nextTab);
    setHighlightedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = highlightedIndex + 1 >= results.length ? 0 : highlightedIndex + 1;
      setHighlightedIndex(next);
      rowRefs.current[next]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = highlightedIndex - 1 < 0 ? results.length - 1 : highlightedIndex - 1;
      setHighlightedIndex(next);
      rowRefs.current[next]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && results.length > 0) {
      const targetIndex = highlightedIndex >= 0 ? highlightedIndex : 0;
      const target = results[targetIndex];
      if (target) {
        e.preventDefault();
        handleOpenMovie(target);
      }
    }
  };

  const filterTabs: { id: SearchMediaTab; label: string }[] = [
    { id: 'ALL', label: 'All' },
    { id: 'MOVIE', label: 'Movies' },
    { id: 'SERIES', label: 'TV Series' },
  ];

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Search cinema catalog"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/82 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md touch-manipulation sm:p-4 sm:pt-16 md:pt-20"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <motion.div
        initial={{ opacity: 0, y: -10, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#18181A]/95 shadow-[0_28px_72px_rgba(0,0,0,0.85)] backdrop-blur-2xl sm:max-h-[calc(100dvh-6rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Header */}
        <div className="shrink-0 border-b border-white/10 px-4 pt-3.5 pb-3 sm:px-5 sm:pt-4">
          <div className="flex items-center gap-3">
            {isSearching && trimmedQuery ? (
              <Loader2 className="h-5 w-5 shrink-0 animate-spin text-white/75" aria-hidden="true" />
            ) : (
              <Search className="h-5 w-5 shrink-0 text-[#B3B3B3]" aria-hidden="true" />
            )}
            <input
              ref={inputRef}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={queryText}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="Search titles, actors, directors, or genres..."
              aria-label="Search titles, actors, directors, or genres"
              className="w-full bg-transparent text-base leading-normal text-white placeholder:text-[#808080] focus:outline-none"
            />
            {queryText.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  handleQueryChange('');
                  inputRef.current?.focus();
                }}
                aria-label="Clear search query"
                className="inline-flex h-7 items-center rounded-full bg-white/10 px-2.5 text-[11px] font-medium text-white/75 transition-colors hover:bg-white/20 hover:text-white shrink-0"
              >
                Clear
              </button>
            )}
            <span className="hidden rounded border border-white/12 bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-white/45 sm:inline-flex shrink-0">
              ESC
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/80 ring-1 ring-inset ring-white/15 transition-all hover:bg-white/20 hover:text-white active:scale-95"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Segmented Media Type Filter Pills */}
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {filterTabs.map((tab) => {
                const isActive = mediaTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleTabChange(tab.id)}
                    className={`rounded-full px-3.5 py-1 text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-white text-[#111111] shadow-sm'
                        : 'bg-white/[0.08] text-white/75 ring-1 ring-inset ring-white/12 hover:bg-white/[0.15] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            {trimmedQuery && !showSkeleton && (
              <span className="text-[11px] font-medium text-white/45 font-mono-tabular">
                {results.length} {results.length === 1 ? 'result' : 'results'}
              </span>
            )}
          </div>
        </div>

        {/* Discovery Chips when Search Box is Empty */}
        {!trimmedQuery && (
          <div className="shrink-0 border-b border-white/10 bg-white/[0.02] px-4 py-3 sm:px-5">
            {recentSearches.length > 0 && (
              <div className="mb-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    Recent
                  </span>
                  <button
                    type="button"
                    onClick={handleClearRecent}
                    className="text-[11px] text-white/45 transition-colors hover:text-white/80"
                  >
                    Clear history
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recentSearches.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        handleQueryChange(term);
                        inputRef.current?.focus();
                      }}
                      className="rounded-full bg-white/[0.08] px-3 py-1 text-xs text-white/85 ring-1 ring-inset ring-white/12 transition-colors hover:bg-white/[0.16] hover:text-white"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-white/45">
                Quick Browse
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_GENRE_CHIPS.map((genre) => (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => {
                      handleQueryChange(genre);
                      inputRef.current?.focus();
                    }}
                    className="rounded-full bg-white/[0.06] px-3 py-1 text-xs text-white/75 ring-1 ring-inset ring-white/10 transition-colors hover:bg-white/[0.15] hover:text-white"
                  >
                    {genre}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Results Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain divide-y divide-white/8 sm:max-h-[430px]">
          {!trimmedQuery && results.length > 0 && (
            <div className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-white/45 sm:px-5">
              Trending Right Now
            </div>
          )}

          {showSkeleton ? (
            <div className="divide-y divide-white/8">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="flex items-center gap-4 px-4 py-3.5 sm:px-5">
                  <div className="h-16 w-11 shrink-0 animate-pulse rounded-md bg-white/10" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-44 animate-pulse rounded bg-white/10" />
                    <div className="h-3 w-32 animate-pulse rounded bg-white/8" />
                    <div className="h-3 w-24 animate-pulse rounded bg-white/6" />
                  </div>
                </div>
              ))}
            </div>
          ) : results.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-sm font-medium text-white/80">
                No titles matched &ldquo;{queryText}&rdquo;
                {mediaTab !== 'ALL'
                  ? ` in ${mediaTab === 'MOVIE' ? 'Movies' : 'TV Series'}`
                  : ''}
                .
              </p>
              <p className="mt-1 text-xs text-white/45">
                Try another title, actor, director, or switch filter tabs above.
              </p>
            </div>
          ) : (
            results.map((movie, idx) => {
              const isHighlighted = idx === highlightedIndex;
              const isInWatchlist = watchlistSet.has(movie.id);
              const subMeta =
                movie.genres.length > 0
                  ? movie.genres
                      .slice(0, 2)
                      .map((g) => g.name)
                      .join(' · ')
                  : movie.watchAvailability.flatrate
                      .slice(0, 2)
                      .map((p) => p.providerName)
                      .join(', ') || 'Cinema Catalog';

              return (
                <div
                  key={movie.id}
                  ref={(el) => {
                    rowRefs.current[idx] = el;
                  }}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors sm:gap-4 sm:px-5 ${
                    isHighlighted ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenMovie(movie)}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left focus-visible:outline-none sm:gap-4"
                  >
                    <div className="h-16 w-11 shrink-0 overflow-hidden rounded-md border border-white/12 bg-[#111]">
                      <PosterArtwork
                        title={movie.title}
                        director={movie.director}
                        releaseYear={movie.releaseYear}
                        posterUrl={movie.posterUrl}
                        posterTheme={movie.posterTheme}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-display text-sm font-semibold text-white truncate sm:text-[15px]">
                          {movie.title}
                        </p>
                        {movie.voteAverage > 0 && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-white/10 px-1.5 py-0.5 text-[11px] font-semibold text-amber-300 font-mono-tabular">
                            <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                            {movie.voteAverage.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#B3B3B3] font-mono-tabular truncate">
                        {movie.mediaType === 'SERIES' ? 'Series' : 'Film'} · {movie.releaseYear}
                        {movie.director &&
                        movie.director !== 'Featured Director' &&
                        movie.director !== 'Showrunner'
                          ? ` · ${movie.director}`
                          : ''}
                        {movie.mediaType === 'SERIES' && movie.seasonsCount
                          ? ` · ${movie.seasonsCount} ${movie.seasonsCount === 1 ? 'Season' : 'Seasons'}`
                          : movie.mediaType === 'MOVIE' && movie.runtimeMinutes > 0 && movie.director !== 'Featured Director'
                            ? ` · ${movie.runtimeMinutes}m`
                            : ''}
                      </p>
                      <p className="mt-0.5 text-xs text-[#8E8E93] truncate">
                        {movie.watchAvailability.flatrate.length > 0
                          ? movie.watchAvailability.flatrate
                              .slice(0, 3)
                              .map((p) => p.providerName)
                              .join(', ')
                          : subMeta}
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleWatchlist(movie.id)}
                      aria-pressed={isInWatchlist}
                      aria-label={isInWatchlist ? `Remove ${movie.title} from My List` : `Add ${movie.title} to My List`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-inset ring-white/15 transition-all hover:bg-white/20 active:scale-95"
                    >
                      {isInWatchlist ? (
                        <Check className="h-4 w-4 text-[#46D369]" aria-hidden="true" />
                      ) : (
                        <Bookmark className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePlay(movie)}
                      aria-label={`Play ${movie.title}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#111111] shadow-md transition-all hover:scale-105 active:scale-95"
                    >
                      <Play className="h-4 w-4 fill-current ml-0.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
