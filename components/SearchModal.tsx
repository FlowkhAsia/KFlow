'use client';

import { Play, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CLIENT_STREAMING_PAGE_QUERY, runGraphQLRequest } from '@/lib/graphql-client';
import type { GraphQLTrace, Movie, StreamingPagePayload } from '@/lib/types';
import PosterArtwork from './PosterArtwork';

interface SearchModalProps {
  initialMovies: Movie[];
  onClose: () => void;
  onSelectMovie: (movie: Movie) => void;
  onPlayMovie: (movie: Movie) => void;
  onTrace: (trace: GraphQLTrace) => void;
}

export default function SearchModal({
  initialMovies,
  onClose,
  onSelectMovie,
  onPlayMovie,
  onTrace,
}: SearchModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [queryText, setQueryText] = useState('');
  const [searchResults, setSearchResults] = useState<Movie[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    inputRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const trimmed = queryText.trim();
    if (!trimmed) {
      return;
    }

    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const { data, trace } = await runGraphQLRequest<{
          streamingPage: StreamingPagePayload;
        }>(
          CLIENT_STREAMING_PAGE_QUERY,
          { region: 'ALL', mediaType: 'ALL', search: trimmed, sortBy: 'POPULARITY' },
          'SearchStreamingCatalog'
        );
        setSearchResults(data.streamingPage.movies);
        onTrace(trace);
      } catch {
        const lower = trimmed.toLowerCase();
        setSearchResults(
          initialMovies.filter(
            (m) =>
              m.title.toLowerCase().includes(lower) ||
              m.director.toLowerCase().includes(lower)
          )
        );
      } finally {
        setIsSearching(false);
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [queryText, initialMovies, onTrace]);

  const results = queryText.trim() ? searchResults : initialMovies.slice(0, 6);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search cinema catalog"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/82 p-4 pt-16 backdrop-blur-sm md:pt-24"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-lg border border-white/15 bg-[#181818] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <Search className="h-5 w-5 text-[#B3B3B3] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Titles, people, genres..."
            className="w-full bg-transparent text-base text-white placeholder:text-[#808080] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 ring-1 ring-inset ring-white/15 backdrop-blur-md transition-all hover:bg-white/20 hover:text-white active:scale-95 shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto divide-y divide-white/8">
          {isSearching ? (
            <div className="px-5 py-8 text-center text-sm text-[#B3B3B3]">
              Querying GraphQL & TMDB catalog...
            </div>
          ) : results.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#B3B3B3]">
              No titles matched &ldquo;{queryText}&rdquo;.
            </div>
          ) : (
            results.map((movie) => (
              <div
                key={movie.id}
                className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-white/[0.05]"
              >
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectMovie(movie);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-4 text-left focus-visible:outline-none"
                >
                  <div className="h-14 w-10 shrink-0 overflow-hidden rounded border border-white/10">
                    <PosterArtwork
                      title={movie.title}
                      director={movie.director}
                      releaseYear={movie.releaseYear}
                      posterUrl={movie.posterUrl}
                      posterTheme={movie.posterTheme}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold text-white truncate">
                      {movie.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#B3B3B3] font-mono-tabular truncate">
                      {movie.mediaType === 'SERIES' ? 'Series' : 'Film'} · {movie.releaseYear} ·{' '}
                      {movie.director} ·{' '}
                      {movie.mediaType === 'SERIES'
                        ? `${movie.seasonsCount ?? 1} ${(movie.seasonsCount ?? 1) === 1 ? 'Season' : 'Seasons'}`
                        : `${movie.runtimeMinutes}m`}
                    </p>
                    <p className="mt-0.5 text-xs text-[#808080] truncate">
                      {movie.watchAvailability.flatrate
                        .map((p) => p.providerName)
                        .join(', ') || 'Digital Rent / Buy'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPlayMovie(movie);
                  }}
                  aria-label={`Play ${movie.title}`}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#111111] shadow-md transition-all hover:scale-105 active:scale-95"
                >
                  <Play className="h-4 w-4 fill-current ml-0.5" aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
