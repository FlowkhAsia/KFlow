'use client';

import Image from 'next/image';
import {
  Captions,
  ExternalLink,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildCustomStreamUrl, isDirectVideoStream } from '@/lib/streaming-url';
import type { Episode, Movie } from '@/lib/types';

interface CinemaPlayerModalProps {
  movie: Movie;
  episode?: Episode | null;
  defaultSubtitles?: boolean;
  defaultQuality?: 'Auto' | '1080p' | '720p';
  streamingMode?: boolean;
  customStreamingUrl?: string;
  onOpenSettings?: () => void;
  onClose: () => void;
}

function formatTimecode(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function CinemaPlayerModal({
  movie,
  episode = null,
  defaultSubtitles = true,
  defaultQuality = 'Auto',
  streamingMode = false,
  customStreamingUrl = '',
  onOpenSettings,
  onClose,
}: CinemaPlayerModalProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const runtimeMinutes = episode?.runtimeMinutes ?? movie.runtimeMinutes;
  const totalSeconds = Math.max(runtimeMinutes * 60, 120);

  const customStreamUrl = useMemo(() => {
    if (!streamingMode || !customStreamingUrl) return null;
    return buildCustomStreamUrl(customStreamingUrl, {
      tmdbId: movie.tmdbId,
      mediaType: movie.mediaType,
      seasonNumber: episode?.seasonNumber ?? 1,
      episodeNumber: episode?.episodeNumber ?? 1,
    });
  }, [
    streamingMode,
    customStreamingUrl,
    movie.tmdbId,
    movie.mediaType,
    episode?.seasonNumber,
    episode?.episodeNumber,
  ]);

  const youtubeVideo = (movie.videos ?? []).find((v) => v.site === 'YouTube' && v.key);
  const [playerMode, setPlayerMode] = useState<'custom' | 'stream' | 'trailer'>(
    customStreamUrl ? 'custom' : episode ? 'stream' : youtubeVideo ? 'trailer' : 'stream'
  );
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentSeconds, setCurrentSeconds] = useState(14);
  const [isMuted, setIsMuted] = useState(false);
  const [showSubtitles, setShowSubtitles] = useState(defaultSubtitles);
  const [quality, setQuality] = useState<'Auto' | '1080p' | '720p'>(defaultQuality);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const chapters = [
    { label: '01. Overture', time: 0 },
    { label: '02. First Signal', time: Math.floor(totalSeconds * 0.22) },
    { label: '03. The Meridian', time: Math.floor(totalSeconds * 0.54) },
    { label: '04. Resolution', time: Math.floor(totalSeconds * 0.82) },
  ];

  const subtitleLines = episode
    ? [
        `Season ${episode.seasonNumber}, Episode ${episode.episodeNumber} — ${episode.name}`,
        episode.overview || `${(movie.overview ?? '').split('.')[0]}.`,
        `${movie.title} · Principal Photography in ${movie.language}.`,
        `Now streaming in ${quality} via ${movie.watchAvailability?.flatrate?.[0]?.providerName ?? 'KFLOW Master'}.`,
      ]
    : [
        movie.tagline || 'Opening sequence in 24fps.',
        `${movie.director} — Principal Photography in ${movie.language}.`,
        `${(movie.overview ?? '').split('.')[0]}.`,
        `Now streaming in ${quality} via ${movie.watchAvailability?.flatrate?.[0]?.providerName ?? 'KFLOW Master'}.`,
      ];

  const activeSubtitle =
    subtitleLines[Math.floor((currentSeconds / 8) % subtitleLines.length)] ?? '';
  const stageBackdropUrl = episode?.stillUrl || movie.backdropUrl;

  useEffect(() => {
    if (!isPlaying || playerMode !== 'stream') return;
    const interval = window.setInterval(() => {
      setCurrentSeconds((prev) => (prev + 1 >= totalSeconds ? 0 : prev + 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isPlaying, playerMode, totalSeconds]);

  const toggleFullscreen = useCallback(async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === ' ' && playerMode === 'stream') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'm') {
        setIsMuted((m) => !m);
      } else if (e.key.toLowerCase() === 'f') {
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, playerMode, toggleFullscreen]);

  const progressPct = Math.min(100, (currentSeconds / totalSeconds) * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Streaming player for ${movie.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-4 backdrop-blur-sm md:p-8"
    >
      <div
        ref={containerRef}
        className="relative flex w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#09090B]"
      >
        {/* Top Player Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-base font-semibold text-white truncate">
              {episode
                ? `${movie.title} · S${episode.seasonNumber} E${episode.episodeNumber}: ${episode.name}`
                : movie.title}
            </h2>
            <p className="text-xs text-zinc-400 font-mono-tabular truncate">
              {episode?.airDate ? episode.airDate.slice(0, 4) : movie.releaseYear} ·{' '}
              {movie.mediaType === 'SERIES' && !episode && playerMode === 'custom'
                ? 'S1 E1 · '
                : ''}
              {movie.director} · {playerMode === 'custom' ? 'Custom Stream' : quality}
            </p>
          </div>

          <div className="flex max-w-full flex-wrap items-center gap-2 shrink-0 sm:gap-2.5">
            {streamingMode && !customStreamUrl && onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-xs font-medium text-white ring-1 ring-inset ring-white/20 transition-colors hover:bg-white/22 whitespace-nowrap"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Stream Link</span>
              </button>
            )}

            {(customStreamUrl || youtubeVideo) && (
              <div className="scrollbar-hide flex max-w-full items-center overflow-x-auto rounded-full bg-white/10 p-0.5 text-[11px] backdrop-blur-xl ring-1 ring-inset ring-white/18 sm:text-xs">
                {customStreamUrl && (
                  <button
                    type="button"
                    onClick={() => setPlayerMode('custom')}
                    className={`rounded-full px-3 py-1 font-medium transition-all whitespace-nowrap ${
                      playerMode === 'custom'
                        ? 'bg-white text-[#111111] shadow-sm'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    Custom Stream
                  </button>
                )}
                {youtubeVideo && (
                  <button
                    type="button"
                    onClick={() => setPlayerMode('trailer')}
                    className={`rounded-full px-3 py-1 font-medium transition-all whitespace-nowrap ${
                      playerMode === 'trailer'
                        ? 'bg-white text-[#111111] shadow-sm'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    Official Trailer
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPlayerMode('stream')}
                  className={`rounded-full px-3 py-1 font-medium transition-all whitespace-nowrap ${
                    playerMode === 'stream'
                      ? 'bg-white text-[#111111] shadow-sm'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  Cinema Master
                </button>
              </div>
            )}

            {playerMode === 'custom' && customStreamUrl && (
              <a
                href={customStreamUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open stream link in new tab"
                title="Open stream link in new tab"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/12 text-white ring-1 ring-inset ring-white/20 backdrop-blur-xl transition-all hover:bg-white/24 active:scale-95"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close player"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/12 text-white ring-1 ring-inset ring-white/20 backdrop-blur-xl transition-all hover:bg-white/24 active:scale-95"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Viewport Stage (16:9 Cinema Aspect) */}
        <div className="relative aspect-video w-full overflow-hidden bg-black">
          {playerMode === 'custom' && customStreamUrl ? (
            isDirectVideoStream(customStreamUrl) ? (
              <video
                key={customStreamUrl}
                src={customStreamUrl}
                controls
                autoPlay
                playsInline
                className="h-full w-full bg-black object-contain"
              />
            ) : (
              <iframe
                key={customStreamUrl}
                src={customStreamUrl}
                title={`${movie.title} stream`}
                allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                allowFullScreen
                referrerPolicy="no-referrer"
                className="h-full w-full border-0 bg-black"
              />
            )
          ) : playerMode === 'trailer' && youtubeVideo ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(
                youtubeVideo.key
              )}?autoplay=1&rel=0`}
              title={`${movie.title} trailer`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          ) : (
            <>
              {/* Atmospheric Cinema Frame Projection */}
              {stageBackdropUrl ? (
                <Image
                  src={stageBackdropUrl}
                  alt={episode ? `${movie.title} — ${episode.name}` : movie.title}
                  fill
                  sizes="100vw"
                  referrerPolicy="no-referrer"
                  className={`object-cover transition-transform duration-[4000ms] ease-linear ${
                    isPlaying ? 'scale-105' : 'scale-100'
                  }`}
                />
              ) : (
                <div
                  className="h-full w-full"
                  style={{
                    background: `radial-gradient(circle at 60% 40%, ${movie.posterTheme.accent}40 0%, ${movie.posterTheme.bgTo} 50%, #050505 100%)`,
                  }}
                />
              )}

              {/* Letterbox & Vignette */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/50" />

              {/* Center Play/Pause Overlay Trigger */}
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                aria-label={isPlaying ? 'Pause stream' : 'Resume stream'}
                className="absolute inset-0 flex items-center justify-center focus-visible:outline-none"
              >
                {!isPlaying && (
                  <span className="flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-black/70 text-white backdrop-blur-sm">
                    <Play className="h-7 w-7 fill-current ml-0.5" aria-hidden="true" />
                  </span>
                )}
              </button>

              {/* Subtitles Track */}
              {showSubtitles && (
                <div className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center px-6">
                  <p className="max-w-2xl rounded-md bg-black/75 px-4 py-1.5 text-center text-sm font-medium text-zinc-100 backdrop-blur-sm md:text-base">
                    {activeSubtitle}
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Transport & Chapter Bar (Stream Mode) */}
        {playerMode === 'stream' && (
          <div className="flex flex-col gap-3 border-t border-white/10 bg-[#0C0C0F] px-5 py-4">
            {/* Scrubber */}
            <div className="flex items-center gap-3">
              <span className="w-16 text-xs text-zinc-400 font-mono-tabular">
                {formatTimecode(currentSeconds)}
              </span>
              <input
                type="range"
                min={0}
                max={totalSeconds}
                value={currentSeconds}
                aria-label="Seek timeline"
                onChange={(e) => setCurrentSeconds(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-[#E50914]"
                style={{
                  background: `linear-gradient(to right, #E50914 ${progressPct}%, #333333 ${progressPct}%)`,
                }}
              />
              <span className="w-16 text-right text-xs text-zinc-400 font-mono-tabular">
                {formatTimecode(totalSeconds)}
              </span>
            </div>

            {/* Controls Row */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#111111] shadow-md transition-all hover:scale-105 active:scale-95"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setCurrentSeconds((s) => Math.max(0, s - 10))}
                  aria-label="Rewind 10 seconds"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-zinc-200 ring-1 ring-inset ring-white/15 backdrop-blur-md transition-all hover:bg-white/20 hover:text-white active:scale-95"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setCurrentSeconds((s) => Math.min(totalSeconds, s + 10))}
                  aria-label="Forward 10 seconds"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-zinc-200 ring-1 ring-inset ring-white/15 backdrop-blur-md transition-all hover:bg-white/20 hover:text-white active:scale-95"
                >
                  <RotateCw className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-zinc-200 ring-1 ring-inset ring-white/15 backdrop-blur-md transition-all hover:bg-white/20 hover:text-white active:scale-95"
                >
                  {isMuted ? (
                    <VolumeX className="h-4 w-4 text-rose-400" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Chapters */}
              <div className="hidden lg:flex items-center gap-1.5">
                {chapters.map((ch) => (
                  <button
                    key={ch.label}
                    type="button"
                    onClick={() => setCurrentSeconds(ch.time)}
                    className="rounded-full bg-white/8 px-3 py-1 text-xs text-zinc-300 ring-1 ring-inset ring-white/12 transition-all hover:bg-white/18 hover:text-white whitespace-nowrap"
                  >
                    {ch.label}
                  </button>
                ))}
              </div>

              {/* Quality, Subtitles, Fullscreen */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSubtitles((s) => !s)}
                  aria-pressed={showSubtitles}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium ring-1 ring-inset backdrop-blur-md transition-all whitespace-nowrap ${
                    showSubtitles
                      ? 'bg-white text-[#111111] ring-white'
                      : 'bg-white/10 text-zinc-300 ring-white/15 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  <Captions className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>CC</span>
                </button>

                <select
                  aria-label="Stream resolution"
                  value={quality}
                  onChange={(e) => setQuality(e.target.value as 'Auto' | '1080p' | '720p')}
                  className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-mono-tabular text-zinc-100 ring-1 ring-inset ring-white/18 backdrop-blur-md focus:outline-none focus:ring-2 focus:ring-white"
                >
                  <option value="Auto" className="bg-[#141414] text-white">Auto</option>
                  <option value="1080p" className="bg-[#141414] text-white">1080p</option>
                  <option value="720p" className="bg-[#141414] text-white">720p</option>
                </select>

                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-zinc-200 ring-1 ring-inset ring-white/15 backdrop-blur-md transition-all hover:bg-white/20 hover:text-white active:scale-95"
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
