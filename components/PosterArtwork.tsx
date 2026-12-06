'use client';

import Image from 'next/image';
import { useState } from 'react';
import type { PosterMotif, PosterTheme } from '@/lib/types';

interface PosterArtworkProps {
  title: string;
  director: string;
  releaseYear: number;
  posterUrl: string | null;
  posterTheme: PosterTheme;
  sizes?: string;
  priority?: boolean;
  className?: string;
}

function MotifGeometry({
  motif,
  accent,
  ink,
}: {
  motif: PosterMotif;
  accent: string;
  ink: string;
}) {
  switch (motif) {
    case 'eclipse':
      return (
        <svg viewBox="0 0 240 240" className="h-full w-full opacity-90" aria-hidden="true">
          <circle cx="120" cy="112" r="58" fill="none" stroke={accent} strokeWidth="2.5" />
          <circle cx="126" cy="108" r="50" fill="#050505" fillOpacity="0.85" />
          <line x1="28" y1="184" x2="212" y2="184" stroke={ink} strokeOpacity="0.25" strokeWidth="1" />
        </svg>
      );
    case 'grid':
      return (
        <svg viewBox="0 0 240 240" className="h-full w-full opacity-85" aria-hidden="true">
          {[48, 84, 120, 156, 192].map((pos) => (
            <g key={pos}>
              <line x1={pos} y1="36" x2={pos} y2="204" stroke={ink} strokeOpacity="0.16" strokeWidth="1" />
              <line x1="36" y1={pos} x2="204" y2={pos} stroke={ink} strokeOpacity="0.16" strokeWidth="1" />
            </g>
          ))}
          <rect x="84" y="84" width="72" height="72" fill="none" stroke={accent} strokeWidth="2.5" />
          <circle cx="156" cy="84" r="6" fill={accent} />
        </svg>
      );
    case 'prism':
      return (
        <svg viewBox="0 0 240 240" className="h-full w-full opacity-90" aria-hidden="true">
          <polygon points="120,38 202,188 38,188" fill="none" stroke={accent} strokeWidth="2.2" />
          <polygon points="120,70 172,174 68,174" fill={accent} fillOpacity="0.12" stroke={ink} strokeOpacity="0.28" strokeWidth="1" />
          <line x1="24" y1="128" x2="216" y2="96" stroke={accent} strokeOpacity="0.7" strokeWidth="1.5" />
        </svg>
      );
    case 'horizon':
      return (
        <svg viewBox="0 0 240 240" className="h-full w-full opacity-90" aria-hidden="true">
          {[76, 94, 112, 130, 148, 166].map((y, idx) => (
            <line
              key={y}
              x1="28"
              y1={y}
              x2="212"
              y2={y}
              stroke={idx === 2 ? accent : ink}
              strokeOpacity={idx === 2 ? 0.95 : 0.2}
              strokeWidth={idx === 2 ? 2.5 : 1}
            />
          ))}
          <circle cx="120" cy="112" r="22" fill={accent} fillOpacity="0.22" stroke={accent} strokeWidth="1.5" />
        </svg>
      );
    case 'beacon':
      return (
        <svg viewBox="0 0 240 240" className="h-full w-full opacity-90" aria-hidden="true">
          <polygon points="120,104 28,44 28,164" fill={accent} fillOpacity="0.16" />
          <polygon points="120,104 212,44 212,164" fill={accent} fillOpacity="0.08" />
          <rect x="112" y="104" width="16" height="92" fill="none" stroke={ink} strokeOpacity="0.45" strokeWidth="1.5" />
          <circle cx="120" cy="104" r="7" fill={accent} />
        </svg>
      );
    case 'arch':
      return (
        <svg viewBox="0 0 240 240" className="h-full w-full opacity-90" aria-hidden="true">
          <path d="M58 200 V106 A62 62 0 0 1 182 106 V200" fill="none" stroke={ink} strokeOpacity="0.35" strokeWidth="2" />
          <path d="M84 200 V112 A36 36 0 0 1 156 112 V200" fill={accent} fillOpacity="0.14" stroke={accent} strokeWidth="2" />
          <line x1="32" y1="200" x2="208" y2="200" stroke={ink} strokeOpacity="0.3" strokeWidth="1" />
        </svg>
      );
    case 'orbital':
      return (
        <svg viewBox="0 0 240 240" className="h-full w-full opacity-90" aria-hidden="true">
          <circle cx="120" cy="120" r="70" fill="none" stroke={ink} strokeOpacity="0.22" strokeWidth="1" />
          <circle cx="120" cy="120" r="46" fill="none" stroke={accent} strokeWidth="2" />
          <ellipse cx="120" cy="120" rx="86" ry="26" transform="rotate(-24 120 120)" fill="none" stroke={ink} strokeOpacity="0.4" strokeWidth="1.2" />
          <circle cx="166" cy="100" r="5" fill={accent} />
        </svg>
      );
    case 'wave':
      return (
        <svg viewBox="0 0 240 240" className="h-full w-full opacity-90" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <path
              key={i}
              d={`M20 ${92 + i * 24} Q 75 ${70 + i * 24}, 120 ${92 + i * 24} T 220 ${92 + i * 24}`}
              fill="none"
              stroke={i === 1 ? accent : ink}
              strokeOpacity={i === 1 ? 0.95 : 0.25}
              strokeWidth={i === 1 ? 2.2 : 1.2}
            />
          ))}
        </svg>
      );
    case 'monolith':
      return (
        <svg viewBox="0 0 240 240" className="h-full w-full opacity-90" aria-hidden="true">
          <rect x="92" y="42" width="56" height="148" fill={accent} fillOpacity="0.16" stroke={accent} strokeWidth="2" />
          <line x1="24" y1="190" x2="216" y2="190" stroke={ink} strokeOpacity="0.35" strokeWidth="1.5" />
          <line x1="148" y1="190" x2="206" y2="146" stroke={ink} strokeOpacity="0.2" strokeWidth="1" />
        </svg>
      );
    case 'spiral':
    default:
      return (
        <svg viewBox="0 0 240 240" className="h-full w-full opacity-90" aria-hidden="true">
          {[22, 42, 62, 82].map((r, i) => (
            <circle
              key={r}
              cx="120"
              cy="116"
              r={r}
              fill="none"
              stroke={i === 1 ? accent : ink}
              strokeOpacity={i === 1 ? 0.95 : 0.22}
              strokeWidth={i === 1 ? 2.2 : 1.2}
            />
          ))}
          <circle cx="120" cy="116" r="5" fill={accent} />
        </svg>
      );
  }
}

export default function PosterArtwork({
  title,
  director,
  releaseYear,
  posterUrl,
  posterTheme,
  sizes = '(max-width: 768px) 50vw, 240px',
  priority = false,
  className = '',
}: PosterArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (posterUrl && !imgFailed) {
    return (
      <div className={`relative h-full w-full overflow-hidden bg-[#111114] ${className}`}>
        <Image
          src={posterUrl}
          alt={`${title} (${releaseYear}) poster`}
          fill
          sizes={sizes}
          priority={priority}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between overflow-hidden p-4 select-none ${className}`}
      style={{
        background: `linear-gradient(155deg, ${posterTheme.bgFrom} 0%, ${posterTheme.bgTo} 100%)`,
        color: posterTheme.ink,
      }}
    >
      <div className="flex items-center justify-between text-[11px] font-mono-tabular tracking-wider opacity-70">
        <span>{releaseYear}</span>
        <span className="truncate max-w-[130px] text-right">{director}</span>
      </div>

      <div className="my-auto aspect-square w-full max-w-[180px] self-center">
        <MotifGeometry
          motif={posterTheme.motif}
          accent={posterTheme.accent}
          ink={posterTheme.ink}
        />
      </div>

      <div className="border-t border-white/12 pt-3">
        <p className="font-display text-base font-semibold leading-tight tracking-tight line-clamp-2">
          {title}
        </p>
      </div>
    </div>
  );
}
