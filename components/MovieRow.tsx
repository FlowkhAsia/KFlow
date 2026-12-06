'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Movie } from '@/lib/types';
import MovieCard from './MovieCard';

interface MovieRowProps {
  title: string;
  movies: Movie[];
  variant?: 'landscape' | 'poster';
  ranked?: boolean;
  watchlistSet: Set<string>;
  onSelectMovie: (movie: Movie) => void;
  onPlayMovie: (movie: Movie) => void;
  onToggleWatchlist: (movieId: string) => void;
  onExploreAll?: () => void;
}

export default function MovieRow({
  title,
  movies,
  variant = 'landscape',
  ranked = false,
  watchlistSet,
  onSelectMovie,
  onPlayMovie,
  onToggleWatchlist,
  onExploreAll,
}: MovieRowProps) {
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
      const totalPages = Math.max(1, Math.ceil(scrollWidth / Math.max(clientWidth, 1)));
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
  }, [movies.length, variant, ranked]);

  if (movies.length === 0) return null;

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
    <section className="group/row relative">
      {/* Row Header aligned to progressive Apple TV horizontal gutters */}
      <div className="mb-3 flex items-center justify-between px-4 sm:px-7 md:px-10 lg:px-12 xl:px-14 2xl:px-16">
        <div className="flex items-center gap-3">
          {onExploreAll ? (
            <button
              type="button"
              onClick={onExploreAll}
              aria-label={`Explore all ${title}`}
              className="group/title inline-flex items-center gap-1 text-left focus-visible:outline-none focus-visible:underline"
            >
              <h2 className="font-display text-lg font-semibold tracking-tight text-[#F5F5F7] transition-colors group-hover/title:text-white md:text-[21px]">
                {title}
              </h2>
              <ChevronRight
                className="h-4 w-4 text-[#8E8E93] transition-all duration-150 group-hover/title:translate-x-0.5 group-hover/title:text-white md:h-[18px] md:w-[18px]"
                strokeWidth={2.75}
                aria-hidden="true"
              />
            </button>
          ) : (
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#F5F5F7] md:text-[21px]">
              {title}
            </h2>
          )}
        </div>

        {/* Page Indicator Dashes */}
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

      {/* Viewport-Aligned Track: Gutter minus 2px anti-clip buffer */}
      <div className="relative">
        {scrollState.canLeft && (
          <button
            type="button"
            onClick={() => scrollRow('left')}
            aria-label={`Scroll ${title} left`}
            className="group/btn absolute inset-y-0 left-0 z-30 hidden w-9 items-center justify-center bg-gradient-to-r from-[#141414]/90 via-[#141414]/45 to-transparent text-white/80 opacity-0 transition-all duration-150 hover:text-white group-hover/row:opacity-100 focus-visible:opacity-100 md:flex md:w-10 lg:w-12 xl:w-14 2xl:w-16"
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
          className="scrollbar-hide mx-[14px] flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-smooth scroll-px-[2px] px-[2px] py-2 sm:mx-[26px] sm:gap-3 md:mx-[38px] md:gap-3.5 lg:mx-[46px] lg:gap-4 xl:mx-[54px] 2xl:mx-[62px]"
        >
          {movies.map((movie, idx) => {
            if (ranked) {
              const rankNum = idx + 1;
              return (
                <div
                  key={movie.id}
                  className="w-[42%] shrink-0 snap-start sm:w-[calc((100%-37px)/4)] md:w-[calc((100%-57px)/5)] lg:w-[calc((100%-81px)/6)] xl:w-[calc((100%-97px)/7)] 2xl:w-[calc((100%-113px)/8)]"
                >
                  <MovieCard
                    movie={movie}
                    variant="poster"
                    rank={rankNum}
                    isInWatchlist={watchlistSet.has(movie.id)}
                    onSelect={onSelectMovie}
                    onQuickPlay={onPlayMovie}
                    onToggleWatchlist={onToggleWatchlist}
                  />
                </div>
              );
            }

            return (
              <div
                key={movie.id}
                className={
                  variant === 'landscape'
                    ? 'w-[82%] shrink-0 snap-start sm:w-[calc((100%-13px)/2)] md:w-[calc((100%-29px)/3)] lg:w-[calc((100%-49px)/4)] xl:w-[calc((100%-49px)/4)] 2xl:w-[calc((100%-65px)/5)]'
                    : 'w-[42%] shrink-0 snap-start sm:w-[calc((100%-37px)/4)] md:w-[calc((100%-57px)/5)] lg:w-[calc((100%-81px)/6)] xl:w-[calc((100%-97px)/7)] 2xl:w-[calc((100%-113px)/8)]'
                }
              >
                <MovieCard
                  movie={movie}
                  variant={variant}
                  isInWatchlist={watchlistSet.has(movie.id)}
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
            className="group/btn absolute inset-y-0 right-0 z-30 hidden w-9 items-center justify-center bg-gradient-to-l from-[#141414]/90 via-[#141414]/45 to-transparent text-white/80 opacity-0 transition-all duration-150 hover:text-white group-hover/row:opacity-100 focus-visible:opacity-100 md:flex md:w-10 lg:w-12 xl:w-14 2xl:w-16"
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
