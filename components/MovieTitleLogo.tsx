'use client';

import Image from 'next/image';
import { useState } from 'react';
import type { Movie } from '@/lib/types';

interface MovieTitleLogoProps {
  movie: Movie;
  size?: 'hero' | 'modal';
  align?: 'left' | 'responsive-center';
}

export default function MovieTitleLogo({
  movie,
  size = 'hero',
  align = 'left',
}: MovieTitleLogoProps) {
  const [logoError, setLogoError] = useState(false);
  const isCenteredMobile = align === 'responsive-center';

  if (movie.logoUrl && !logoError) {
    return (
      <div
        className={
          size === 'hero'
            ? `relative h-14 w-full max-w-[240px] sm:h-24 sm:max-w-[420px] md:h-28 md:max-w-[460px] ${
                isCenteredMobile ? 'mx-auto sm:mx-0' : ''
              }`
            : `relative h-14 w-full max-w-[260px] sm:h-16 sm:max-w-[320px] ${
                isCenteredMobile ? 'mx-auto sm:mx-0' : ''
              }`
        }
      >
        <h1 className="sr-only">{movie.title}</h1>
        <Image
          src={movie.logoUrl}
          alt={movie.title}
          fill
          priority={size === 'hero'}
          sizes={size === 'hero' ? '(max-width: 640px) 240px, (max-width: 768px) 420px, 460px' : '320px'}
          referrerPolicy="no-referrer"
          onError={() => setLogoError(true)}
          className={`object-contain drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)] ${
            isCenteredMobile ? 'object-center sm:object-left' : 'object-left'
          }`}
        />
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col ${
        isCenteredMobile ? 'items-center text-center sm:items-start sm:text-left' : 'items-start'
      }`}
    >
      <h1
        className="font-display font-bold uppercase tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)] leading-[1.02]"
        style={{
          fontSize:
            size === 'hero'
              ? 'clamp(1.85rem, 4.6vw, 4rem)'
              : 'clamp(1.65rem, 3vw, 2.35rem)',
          textWrap: 'balance',
        }}
      >
        {movie.title}
      </h1>
      <span
        className="mt-2.5 h-1 w-12 sm:w-14"
        style={{ backgroundColor: movie.posterTheme.accent || '#E50914' }}
        aria-hidden="true"
      />
    </div>
  );
}
