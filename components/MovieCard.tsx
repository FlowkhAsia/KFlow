'use client';

import Image from 'next/image';
import { Check, Info, MoreHorizontal, Play, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Movie } from '@/lib/types';
import PosterArtwork from './PosterArtwork';

interface MovieCardProps {
  movie: Movie;
  variant?: 'poster' | 'landscape';
  rank?: number;
  isInWatchlist: boolean;
  onSelect: (movie: Movie) => void;
  onQuickPlay: (movie: Movie) => void;
  onToggleWatchlist: (movieId: string) => void;
}

interface MenuCoords {
  left: number;
  top?: number;
  bottom?: number;
}

function AppleCardActionMenu({
  menuRef,
  coords,
  movieTitle,
  isInWatchlist,
  onPlay,
  onToggleWatchlist,
  onOpenDetails,
}: {
  menuRef: React.RefObject<HTMLDivElement | null>;
  coords: MenuCoords;
  movieTitle: string;
  isInWatchlist: boolean;
  onPlay: () => void;
  onToggleWatchlist: () => void;
  onOpenDetails: () => void;
}) {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Actions for ${movieTitle}`}
      onClick={(e) => e.stopPropagation()}
      style={{
        left: `${coords.left}px`,
        ...(coords.bottom !== undefined
          ? { bottom: `${coords.bottom}px` }
          : { top: `${coords.top ?? 0}px` }),
      }}
      className="fixed z-[90] w-44 overflow-hidden rounded-xl bg-black/50 p-1 text-left text-xs font-medium text-white backdrop-blur-2xl ring-1 ring-inset ring-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_18px_38px_rgba(0,0,0,0.75)]"
    >
      <button
        type="button"
        role="menuitem"
        onClick={(e) => {
          e.stopPropagation();
          onPlay();
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-white transition-colors hover:bg-white/15"
      >
        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
        <span>Play</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={(e) => {
          e.stopPropagation();
          onToggleWatchlist();
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-white transition-colors hover:bg-white/15"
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

      <button
        type="button"
        role="menuitem"
        onClick={(e) => {
          e.stopPropagation();
          onOpenDetails();
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-white transition-colors hover:bg-white/15"
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
        <span>View Details</span>
      </button>
    </div>,
    document.body
  );
}

export default function MovieCard({
  movie,
  variant = 'poster',
  rank,
  isInWatchlist,
  onSelect,
  onQuickPlay,
  onToggleWatchlist,
}: MovieCardProps) {
  const [imgError, setImgError] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [menuCoords, setMenuCoords] = useState<MenuCoords | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const menuOpen = menuCoords !== null;
  const isSeries = movie.mediaType === 'SERIES';

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setMenuCoords(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuCoords(null);
    };

    const handleScroll = () => {
      setMenuCoords(null);
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [menuOpen]);

  const handleToggleMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (menuOpen) {
      setMenuCoords(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 176;
    const left = Math.min(
      Math.max(12, rect.right - menuWidth),
      window.innerWidth - menuWidth - 12
    );

    if (rect.top > 150) {
      setMenuCoords({
        left,
        bottom: window.innerHeight - rect.top + 8,
      });
    } else {
      setMenuCoords({
        left,
        top: rect.bottom + 8,
      });
    }
  };

  const threeDotButton = (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleToggleMenu}
      aria-haspopup="menu"
      aria-expanded={menuOpen}
      aria-label={`More actions for ${movie.title}`}
      className={`pointer-events-auto absolute bottom-2 right-2 z-30 inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md ring-1 ring-inset ring-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_4px_14px_rgba(0,0,0,0.3)] transition-all duration-150 hover:bg-white/20 hover:ring-white/45 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
        menuOpen
          ? 'opacity-100'
          : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
      }`}
    >
      <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );

  const actionMenu = menuCoords ? (
    <AppleCardActionMenu
      menuRef={menuRef}
      coords={menuCoords}
      movieTitle={movie.title}
      isInWatchlist={isInWatchlist}
      onPlay={() => {
        setMenuCoords(null);
        onQuickPlay(movie);
      }}
      onToggleWatchlist={() => {
        setMenuCoords(null);
        onToggleWatchlist(movie.id);
      }}
      onOpenDetails={() => {
        setMenuCoords(null);
        onSelect(movie);
      }}
    />
  ) : null;

  if (variant === 'landscape') {
    const rawLandscapeSrc = movie.backdropUrl || movie.posterUrl;
    const landscapeSrc = rawLandscapeSrc?.replace('/t/p/w1280/', '/t/p/w780/') ?? null;
    return (
      <article className="group relative flex flex-col">
        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#181818] after:pointer-events-none after:absolute after:inset-0 after:z-20 after:rounded-xl after:ring-1 after:ring-inset after:ring-white/12 after:transition-colors after:duration-150 group-hover:z-20 group-hover:after:ring-white/35">
          <button
            type="button"
            onClick={() => onSelect(movie)}
            className="relative h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label={`Open ${movie.title}`}
          >
            {landscapeSrc && !imgError ? (
              <Image
                src={landscapeSrc}
                alt={`${movie.title} still`}
                fill
                sizes="(max-width: 768px) 75vw, 310px"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="object-cover"
              />
            ) : (
              <div
                className="h-full w-full"
                style={{
                  background: `linear-gradient(135deg, ${movie.posterTheme.bgFrom} 0%, ${movie.posterTheme.bgTo} 100%)`,
                }}
              />
            )}

            {/* Measured Cinema Gradient Scrim */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/15" />

            {/* Top-Left Brand Kicker on Hover */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
              <span className="text-[10px] font-semibold tracking-wider uppercase text-white/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                <span className="text-[#E50914] font-bold">K</span> {isSeries ? 'SERIES' : 'FILM'}
              </span>
            </div>

            {/* Official Logo Title or Clean Display Title */}
            <div className="absolute inset-x-0 bottom-0 flex flex-col justify-end p-3.5 pr-12">
              {movie.logoUrl && !logoError ? (
                <div className="relative h-9 w-40">
                  <Image
                    src={movie.logoUrl}
                    alt={movie.title}
                    fill
                    sizes="160px"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoError(true)}
                    className="object-contain object-left drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]"
                  />
                </div>
              ) : (
                <p className="font-display text-base font-bold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] truncate">
                  {movie.title}
                </p>
              )}
              <p className="mt-1 text-[11px] text-[#CCCCCC] font-mono-tabular truncate">
                {movie.genres.slice(0, 2).map((g) => g.name).join(' · ')}
              </p>
            </div>
          </button>

          {threeDotButton}
        </div>
        {actionMenu}
      </article>
    );
  }

  if (rank !== undefined) {
    const topTenPosterUrl = movie.cleanPosterUrl || movie.posterUrl;
    return (
      <article className="group relative flex flex-col">
        <div className="@container relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#181818] after:pointer-events-none after:absolute after:inset-0 after:z-20 after:rounded-xl after:ring-1 after:ring-inset after:ring-white/12 after:transition-colors after:duration-150 group-hover:z-20 group-hover:after:ring-white/35">
          <button
            type="button"
            onClick={() => onSelect(movie)}
            className="h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label={`#${rank} ${movie.title}`}
          >
            <PosterArtwork
              title={movie.title}
              director={movie.director}
              releaseYear={movie.releaseYear}
              posterUrl={topTenPosterUrl}
              posterTheme={movie.posterTheme}
            />
          </button>

          {/* Soft Top-Left Corner Vignette + Apple TV+ Frosted-Glass Rank Numeral + Hover K Label */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(ellipse_at_top_left,rgba(0,0,0,0.34)_0%,rgba(0,0,0,0.1)_45%,transparent_72%)]" />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-[7.5%] top-[5.5%] z-10 font-display text-[29cqw] font-bold leading-[0.84] tracking-[-0.045em] bg-gradient-to-b from-white via-white/92 to-white/68 bg-clip-text text-transparent drop-shadow-[0_2px_14px_rgba(0,0,0,0.45)] select-none"
          >
            {rank}
          </span>
          <span className="pointer-events-none absolute right-2.5 top-2.5 z-10 text-[10px] font-semibold tracking-wider uppercase text-white/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
            <span className="text-[#E50914] font-bold">K</span> {isSeries ? 'SERIES' : 'FILM'}
          </span>

          {/* Bottom Centered Title Logo + Single Genre */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center justify-end bg-gradient-to-t from-black/92 via-black/55 to-transparent px-2.5 pb-3 pt-14 text-center">
            {movie.logoUrl && !logoError ? (
              <div className="relative h-8 w-full max-w-[120px]">
                <Image
                  src={movie.logoUrl}
                  alt={movie.title}
                  fill
                  sizes="120px"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="object-contain object-center drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]"
                />
              </div>
            ) : (
              <p className="font-display text-sm font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] line-clamp-2">
                {movie.title}
              </p>
            )}
            <p className="mt-1 max-w-full text-[11px] font-medium tracking-wide text-white/75 truncate">
              {movie.genres[0]?.name ?? (isSeries ? 'Series' : 'Film')}
            </p>
          </div>

          {threeDotButton}
        </div>
        {actionMenu}
      </article>
    );
  }

  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#181818] after:pointer-events-none after:absolute after:inset-0 after:z-20 after:rounded-xl after:ring-1 after:ring-inset after:ring-white/12 after:transition-colors after:duration-150 group-hover:z-20 group-hover:after:ring-white/35">
        <button
          type="button"
          onClick={() => onSelect(movie)}
          className="h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label={`Open details for ${movie.title}`}
        >
          <PosterArtwork
            title={movie.title}
            director={movie.director}
            releaseYear={movie.releaseYear}
            posterUrl={movie.posterUrl}
            posterTheme={movie.posterTheme}
          />
        </button>

        {/* Subtle Top-Left Brand Kicker */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between bg-gradient-to-b from-black/70 via-black/25 to-transparent p-2.5">
          <span className="text-[10px] font-semibold tracking-wider uppercase text-white/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            <span className="text-[#E50914] font-bold">K</span>{' '}
            <span className="opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
              {isSeries ? 'SERIES' : 'FILM'}
            </span>
          </span>
        </div>

        {threeDotButton}
      </div>
      {actionMenu}
    </article>
  );
}
