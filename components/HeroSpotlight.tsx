'use client';

import Image from 'next/image';
import { Info, Play, Star } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { Movie } from '@/lib/types';
import MovieTitleLogo from './MovieTitleLogo';

interface HeroSpotlightProps {
  movies: Movie[];
  isPaused?: boolean;
  onWatch: (movie: Movie) => void;
  onInspect: (movie: Movie) => void;
}

const SLIDE_DURATION_MS = 8000;

function formatRuntime(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function computeTwoLineClampText(
  el: HTMLParagraphElement,
  fullText: string
): string | null {
  const width = el.getBoundingClientRect().width;
  if (width <= 0) return null;

  const computed = window.getComputedStyle(el);
  const fontSize = parseFloat(computed.fontSize) || 14;
  const lineHeight = parseFloat(computed.lineHeight) || fontSize * 1.625;
  const maxTwoLinesHeight = lineHeight * 2 + 4;

  const probe = document.createElement('p');
  probe.style.position = 'fixed';
  probe.style.top = '-9999px';
  probe.style.left = '-9999px';
  probe.style.visibility = 'hidden';
  probe.style.pointerEvents = 'none';
  probe.style.margin = '0';
  probe.style.padding = '0';
  probe.style.boxSizing = computed.boxSizing;
  probe.style.width = `${width}px`;
  probe.style.fontFamily = computed.fontFamily;
  probe.style.fontSize = computed.fontSize;
  probe.style.fontWeight = computed.fontWeight;
  probe.style.lineHeight = computed.lineHeight;
  probe.style.letterSpacing = computed.letterSpacing;
  probe.style.textAlign = computed.textAlign;
  probe.style.wordBreak = computed.wordBreak;

  const suffix = document.createElement('span');
  suffix.style.whiteSpace = 'nowrap';
  suffix.appendChild(document.createTextNode('\u2026 '));
  const moreSpan = document.createElement('span');
  moreSpan.style.fontWeight = '600';
  moreSpan.textContent = 'More';
  suffix.appendChild(moreSpan);

  document.body.appendChild(probe);

  try {
    probe.textContent = fullText;
    if (probe.scrollHeight <= maxTwoLinesHeight) {
      return null;
    }

    const words = fullText.trim().split(/\s+/);
    let low = 1;
    let high = words.length;
    let best = '';

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const candidate = words.slice(0, mid).join(' ');
      probe.textContent = candidate;
      probe.appendChild(suffix);

      if (probe.scrollHeight <= maxTwoLinesHeight) {
        best = candidate;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    const cleaned = best.replace(/[,:;.\-–—]+$/, '').trim();
    return cleaned || words[0] || '';
  } finally {
    document.body.removeChild(probe);
  }
}

function HeroOverview({
  overview,
  expanded,
  onToggle,
}: {
  overview: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const [clampResult, setClampResult] = useState<{
    source: string;
    clamped: string | null;
  } | null>(null);
  const textRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    const el = textRef.current;
    if (!el || expanded) return;

    const measure = () => {
      if (el.getBoundingClientRect().width <= 0) return;
      const clamped = computeTwoLineClampText(el, overview);
      setClampResult({ source: overview, clamped });
    };

    const frame = window.requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(el);

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [overview, expanded]);

  const isMeasured = clampResult?.source === overview;
  const clampedText = isMeasured ? clampResult.clamped : null;

  return (
    <div className="mt-3 hidden w-full max-w-xl sm:block">
      <p
        ref={textRef}
        className={`text-sm leading-relaxed text-white/95 drop-shadow-[0_1px_8px_rgba(0,0,0,0.65)] md:text-base ${
          !expanded && !isMeasured ? 'line-clamp-2' : ''
        }`}
      >
        {expanded ? (
          <>
            {overview}{' '}
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={true}
              className="inline font-semibold text-white underline-offset-4 transition-colors hover:text-white/80 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              Less
            </button>
          </>
        ) : clampedText ? (
          <>
            {clampedText}
            <span className="whitespace-nowrap">
              <span aria-hidden="true" className="text-white/75">
                &hellip;{' '}
              </span>
              <button
                type="button"
                onClick={onToggle}
                aria-expanded={false}
                className="inline font-semibold text-white transition-colors hover:text-white/80 hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
              >
                More
              </button>
            </span>
          </>
        ) : (
          overview
        )}
      </p>
    </div>
  );
}

export default function HeroSpotlight({
  movies,
  isPaused = false,
  onWatch,
  onInspect,
}: HeroSpotlightProps) {
  const slides = movies.slice(0, 5);
  const [activeIndex, setActiveIndex] = useState(0);
  const [expandedSlideId, setExpandedSlideId] = useState<string | null>(null);
  const [failedBackdrops, setFailedBackdrops] = useState<Record<string, boolean>>({});
  const [failedMobilePosters, setFailedMobilePosters] = useState<Record<string, boolean>>({});
  const touchStartX = useRef<number | null>(null);

  const slideCount = slides.length;
  const safeIndex = slideCount > 0 ? activeIndex % slideCount : 0;
  const movie = slides[safeIndex];
  const isOverviewExpanded = Boolean(movie && expandedSlideId === movie.id);

  useEffect(() => {
    if (slideCount <= 1 || isPaused || isOverviewExpanded) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slideCount);
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [slideCount, isPaused, isOverviewExpanded, safeIndex]);

  if (!movie) return null;

  const backdropError = Boolean(failedBackdrops[movie.id]);
  const mobileCleanPosterUrl =
    movie.cleanPosterUrl && !failedMobilePosters[movie.id]
      ? movie.cleanPosterUrl.replace('/t/p/w500/', '/t/p/w780/')
      : null;
  const mobileArtworkUrl = mobileCleanPosterUrl || (!backdropError ? movie.backdropUrl : null);
  const isSeries = movie.mediaType === 'SERIES';
  const durationLabel = isSeries
    ? `${movie.seasonsCount ?? 1} ${(movie.seasonsCount ?? 1) === 1 ? 'Season' : 'Seasons'}`
    : formatRuntime(movie.runtimeMinutes);

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    if (touchStartX.current === null || slideCount <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 48) return;
    if (delta < 0) {
      setActiveIndex((prev) => (prev + 1) % slideCount);
    } else {
      setActiveIndex((prev) => (prev - 1 + slideCount) % slideCount);
    }
  };

  return (
    <section
      aria-label="Featured films and series spotlight slider"
      className="relative w-full overflow-hidden bg-[#141414]"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Seamless Overlapping Cinema Backdrop Crossfade */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <AnimatePresence initial={false} mode="sync">
          <motion.div
            key={movie.id}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            {/* Mobile Vertical Key-Art (Textless Poster when available, else Backdrop) */}
            {mobileArtworkUrl ? (
              <Image
                src={mobileArtworkUrl}
                alt={`${movie.title} cinema artwork`}
                fill
                priority
                sizes="100vw"
                referrerPolicy="no-referrer"
                onError={() => {
                  if (mobileCleanPosterUrl) {
                    setFailedMobilePosters((prev) => ({ ...prev, [movie.id]: true }));
                  } else {
                    setFailedBackdrops((prev) => ({ ...prev, [movie.id]: true }));
                  }
                }}
                className="object-cover object-[center_18%] sm:hidden"
              />
            ) : (
              <div
                className="h-full w-full sm:hidden"
                style={{
                  background: `radial-gradient(circle at 75% 35%, ${movie.posterTheme.accent}33 0%, ${movie.posterTheme.bgTo} 45%, #141414 100%)`,
                }}
              />
            )}

            {/* Desktop / Tablet Widescreen Backdrop */}
            {movie.backdropUrl && !backdropError ? (
              <Image
                src={movie.backdropUrl}
                alt={`${movie.title} cinema backdrop`}
                fill
                priority
                sizes="100vw"
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedBackdrops((prev) => ({ ...prev, [movie.id]: true }))
                }
                className="hidden object-cover object-center sm:block"
              />
            ) : (
              <div
                className="hidden h-full w-full sm:block"
                style={{
                  background: `radial-gradient(circle at 75% 35%, ${movie.posterTheme.accent}33 0%, ${movie.posterTheme.bgTo} 45%, #141414 100%)`,
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>

        {/* Subtle Top Legibility Scrim + Focused Edge Vignettes & Bottom #141414 Seamless Fade */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/25 to-transparent sm:hidden" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-[#141414] via-[#141414]/40 via-35% to-transparent sm:hidden" />

        <div className="pointer-events-none absolute inset-x-0 top-0 hidden h-28 bg-gradient-to-b from-black/30 to-transparent sm:block" />
        <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-[62%] max-w-[880px] bg-gradient-to-r from-[#141414]/82 via-[#141414]/35 via-42% to-transparent sm:block" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-[42%] bg-gradient-to-t from-[#141414] via-[#141414]/50 via-30% to-transparent sm:block" />
      </div>

      {/* Aligned Container Matching TopNav & MovieRow Gutters */}
      <div className="relative z-10 mx-auto flex min-h-[75svh] max-w-[1800px] flex-col justify-end px-4 pb-16 pt-[38svh] sm:min-h-[540px] sm:px-7 sm:pb-20 sm:pt-28 md:min-h-[600px] md:px-10 md:pb-24 lg:min-h-[650px] lg:px-12 lg:pb-28 xl:min-h-[700px] xl:px-14 2xl:min-h-[740px] 2xl:px-16">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end sm:gap-6">
          <div className="flex w-full max-w-2xl flex-col items-center pb-0.5 text-center sm:items-start sm:pb-3 sm:text-left md:pb-4 xl:max-w-3xl">
            <AnimatePresence mode="wait">
              <motion.div
                key={`meta-${movie.id}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="flex w-full flex-col items-center sm:items-start"
              >
                <p className="mb-2.5 text-[11px] font-semibold tracking-[0.22em] uppercase text-white/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.65)] sm:mb-3 sm:text-xs">
                  <span className="text-[#E50914] font-bold">K</span>{' '}
                  {isSeries ? 'SERIES' : 'FILM'}
                </p>

                <MovieTitleLogo key={movie.id} movie={movie} size="hero" align="responsive-center" />

                {/* Unboxed Metadata Line */}
                <div className="mt-3.5 flex w-full max-w-full flex-nowrap items-center justify-center gap-x-2 overflow-hidden whitespace-nowrap text-[13px] text-white/95 drop-shadow-[0_1px_8px_rgba(0,0,0,0.65)] font-mono-tabular sm:mt-4 sm:flex-wrap sm:justify-start sm:gap-x-2.5 sm:gap-y-1 sm:text-sm">
                  <span
                    aria-label={`Rated ${movie.voteAverage.toFixed(1)} out of 10`}
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-white"
                  >
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                    <span>{movie.voteAverage.toFixed(1)}</span>
                  </span>
                  <span aria-hidden="true" className="shrink-0 text-white/35">·</span>
                  <span className="shrink-0">{movie.releaseYear}</span>
                  <span aria-hidden="true" className="hidden shrink-0 text-white/35 sm:inline">·</span>
                  <span className="hidden shrink-0 sm:inline">{durationLabel}</span>
                  {movie.genres.length > 0 && (
                    <>
                      <span aria-hidden="true" className="shrink-0 text-white/35">·</span>
                      <span className="min-w-0 truncate sm:overflow-visible sm:whitespace-normal">
                        {movie.genres[0].name}
                        {movie.genres[1] && (
                          <span className="hidden sm:inline"> · {movie.genres[1].name}</span>
                        )}
                      </span>
                    </>
                  )}
                </div>

                <HeroOverview
                  overview={movie.overview}
                  expanded={isOverviewExpanded}
                  onToggle={() =>
                    setExpandedSlideId((prev) => (prev === movie.id ? null : movie.id))
                  }
                />
              </motion.div>
            </AnimatePresence>

            {/* Apple TV+ White Primary Pill + Translucent Liquid-Glass Action Controls */}
            <div className="mt-5 flex flex-nowrap items-center justify-center gap-3 sm:mt-6 sm:justify-start">
              <button
                type="button"
                onClick={() => onWatch(movie)}
                className="inline-flex h-12 items-center gap-2.5 rounded-full bg-white px-7 text-[15px] font-semibold tracking-[-0.01em] text-[#0A0A0C] shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-all duration-150 hover:bg-white/92 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:px-8"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Play</span>
              </button>

              <button
                type="button"
                onClick={() => onInspect(movie)}
                aria-label="More Info"
                className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.14] text-[15px] font-medium text-white backdrop-blur-2xl ring-1 ring-inset ring-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_10px_28px_rgba(0,0,0,0.35)] transition-all duration-150 hover:bg-white/[0.22] hover:ring-white/40 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:w-auto sm:gap-2 sm:px-6"
              >
                <Info className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden="true" />
                <span className="hidden sm:inline">More Info</span>
              </button>
            </div>
          </div>

          {/* Right Edge on Desktop / Centered on Mobile: Apple TV Slide Progress Indicators */}
          {slides.length > 1 && (
            <div className="flex items-center justify-center sm:justify-end sm:pb-1">
              <div
                role="tablist"
                aria-label="Hero slider slides"
                className="flex items-center gap-2 py-1"
              >
                {slides.map((slide, idx) => {
                  const isActive = idx === safeIndex;
                  const isCompleted = idx < safeIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`Show ${slide.title}`}
                      onClick={() => setActiveIndex(idx)}
                      className={`relative h-2 overflow-hidden rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.35)] transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                        isActive
                          ? 'w-7 bg-white/35'
                          : isCompleted
                            ? 'w-2 bg-white hover:bg-white/90'
                            : 'w-2 bg-white/35 hover:bg-white/60'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          key={`progress-${safeIndex}-${isPaused || isOverviewExpanded ? 'paused' : 'run'}`}
                          initial={{ scaleX: 0 }}
                          animate={{
                            scaleX: isPaused || isOverviewExpanded ? 0.35 : 1,
                          }}
                          transition={{
                            duration:
                              isPaused || isOverviewExpanded
                                ? 0.2
                                : SLIDE_DURATION_MS / 1000,
                            ease: 'linear',
                          }}
                          className="absolute inset-y-0 left-0 w-full origin-left bg-white"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
