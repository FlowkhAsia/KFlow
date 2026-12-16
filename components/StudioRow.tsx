'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { cancelHoverPrefetch, scheduleHoverPrefetch } from '@/lib/graphql-client';
import type { Network, Studio } from '@/lib/types';

type BrandShowcaseItem = Studio | Network;

interface StudioRowProps {
  title?: string;
  studios: BrandShowcaseItem[];
  activeStudioSlug?: string;
  onSelectStudio: (studio: BrandShowcaseItem) => void;
  onPrefetchStudio?: (studio: BrandShowcaseItem) => void;
}

export default function StudioRow({
  title = 'Studios',
  studios,
  activeStudioSlug,
  onSelectStudio,
  onPrefetchStudio,
}: StudioRowProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [failedLogos, setFailedLogos] = useState<Record<number, boolean>>({});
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
  }, [studios.length]);

  if (studios.length === 0) return null;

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
        <div className="flex items-center gap-1">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[#F5F5F7] md:text-[21px]">
            {title}
          </h2>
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

      {/* Viewport-Aligned Track */}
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
          {studios.map((studio) => {
            const isSelected = activeStudioSlug === studio.slug;
            const showLogo = Boolean(studio.logoUrl && !failedLogos[studio.id]);

            return (
              <button
                key={studio.id}
                type="button"
                onMouseEnter={() =>
                  scheduleHoverPrefetch(`brand-${studio.slug}`, () =>
                    onPrefetchStudio?.(studio)
                  )
                }
                onMouseLeave={() => cancelHoverPrefetch(`brand-${studio.slug}`)}
                onFocus={() =>
                  scheduleHoverPrefetch(`brand-${studio.slug}`, () =>
                    onPrefetchStudio?.(studio)
                  )
                }
                onBlur={() => cancelHoverPrefetch(`brand-${studio.slug}`)}
                onTouchStart={() => onPrefetchStudio?.(studio)}
                onClick={() => onSelectStudio(studio)}
                aria-label={`Explore ${studio.name}`}
                aria-pressed={isSelected}
                className={`group/studio relative flex aspect-[16/9] w-[48%] shrink-0 snap-start items-center justify-center overflow-hidden rounded-xl bg-[#1C1C1F] px-6 py-4 sm:px-7 sm:py-5 transition-all duration-200 hover:bg-[#242429] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:w-[calc((100%-25px)/3)] md:w-[calc((100%-43px)/4)] lg:w-[calc((100%-65px)/5)] xl:w-[calc((100%-81px)/6)] 2xl:w-[calc((100%-97px)/7)] after:pointer-events-none after:absolute after:inset-0 after:rounded-xl after:ring-1 after:ring-inset after:transition-colors ${
                  isSelected
                    ? 'after:ring-white/60 bg-[#27272C]'
                    : 'after:ring-white/12 hover:after:ring-white/35'
                }`}
              >
                {/* Subtle studio ambient radial glow on hover */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-20 transition-opacity duration-300 group-hover/studio:opacity-45"
                  style={{
                    background: `radial-gradient(circle at 50% 60%, ${studio.accentColor}40 0%, transparent 72%)`,
                  }}
                />
                {/* Subtle top specular glass sheen */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
                />

                {showLogo ? (
                  <div className="relative z-10 h-full w-full">
                    <Image
                      src={studio.logoUrl!}
                      alt={studio.name}
                      fill
                      sizes="(max-width: 640px) 48vw, (max-width: 1024px) 25vw, 18vw"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedLogos((prev) => ({ ...prev, [studio.id]: true }))
                      }
                      className={`object-contain object-center transition-transform duration-200 group-hover/studio:scale-105 ${
                        studio.invertLogo
                          ? 'brightness-0 invert drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]'
                          : 'drop-shadow-[0_4px_14px_rgba(0,0,0,0.6)]'
                      }`}
                    />
                  </div>
                ) : (
                  <span className="relative z-10 font-display text-base font-extrabold tracking-wide uppercase text-white/90 sm:text-lg">
                    {studio.name}
                  </span>
                )}
              </button>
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
