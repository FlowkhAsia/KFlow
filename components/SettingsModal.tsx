'use client';

import {
  Bookmark,
  Captions,
  Check,
  Code2,
  History,
  Link2,
  PlayCircle,
  Radio,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { buildCustomStreamUrl, validateStreamingUrl } from '@/lib/streaming-url';

export type StreamQualityPreference = 'Auto' | '1080p' | '720p';

export interface UserPreferences {
  autoplayHero: boolean;
  defaultSubtitles: boolean;
  defaultQuality: StreamQualityPreference;
  streamingMode: boolean;
  customStreamingUrl: string;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  autoplayHero: true,
  defaultSubtitles: true,
  defaultQuality: 'Auto',
  streamingMode: false,
  customStreamingUrl: '',
};

const RECENT_SEARCHES_KEY = 'kflow_recent_searches';

function readRecentSearchesCount(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

interface SettingsModalProps {
  preferences: UserPreferences;
  watchlistCount: number;
  onUpdatePreferences: (next: UserPreferences) => void;
  onClearWatchlist: () => void;
  onOpenExplorer: () => void;
  onClose: () => void;
}

export default function SettingsModal({
  preferences,
  watchlistCount,
  onUpdatePreferences,
  onClearWatchlist,
  onOpenExplorer,
  onClose,
}: SettingsModalProps) {
  const [recentCount, setRecentCount] = useState<number>(() => readRecentSearchesCount());
  const [draftUrl, setDraftUrl] = useState<string>(preferences.customStreamingUrl);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const handleClearRecentSearches = () => {
    try {
      window.localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // Ignore storage errors
    }
    setRecentCount(0);
  };

  const handleUrlInputChange = (nextRaw: string) => {
    setDraftUrl(nextRaw);
    setJustSaved(false);
    const result = validateStreamingUrl(nextRaw);
    if (result.valid) {
      setUrlError(null);
      if (result.normalized !== preferences.customStreamingUrl) {
        onUpdatePreferences({
          ...preferences,
          customStreamingUrl: result.normalized,
        });
      }
    }
  };

  const handleCommitUrl = () => {
    const result = validateStreamingUrl(draftUrl);
    if (!result.valid) {
      setUrlError(result.error ?? 'Enter a valid domain or URL.');
      return;
    }
    setUrlError(null);
    setDraftUrl(result.normalized);
    onUpdatePreferences({
      ...preferences,
      customStreamingUrl: result.normalized,
    });
    if (result.normalized) {
      setJustSaved(true);
    }
  };

  const handleClearStreamingUrl = () => {
    setDraftUrl('');
    setUrlError(null);
    setJustSaved(false);
    onUpdatePreferences({
      ...preferences,
      customStreamingUrl: '',
    });
  };

  const moviePreviewUrl = preferences.streamingMode
    ? buildCustomStreamUrl(draftUrl, {
        tmdbId: 550,
        mediaType: 'MOVIE',
      })
    : null;
  const tvPreviewUrl = preferences.streamingMode
    ? buildCustomStreamUrl(draftUrl, {
        tmdbId: 1399,
        mediaType: 'SERIES',
        seasonNumber: 1,
        episodeNumber: 1,
      })
    : null;

  const isUrlSaved =
    Boolean(preferences.customStreamingUrl) &&
    validateStreamingUrl(draftUrl).normalized === preferences.customStreamingUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg overflow-hidden rounded-3xl bg-[#1C1C1E]/95 text-white shadow-[0_24px_70px_rgba(0,0,0,0.75)] ring-1 ring-inset ring-white/15 backdrop-blur-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-white/80" aria-hidden="true" />
            <h2 className="text-base font-semibold tracking-tight text-white">
              Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-6 overflow-y-auto px-6 py-5">
          {/* Streaming Source */}
          <section className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
              Streaming Source
            </h3>
            <div className="divide-y divide-white/10 overflow-hidden rounded-2xl bg-white/[0.05] ring-1 ring-inset ring-white/10">
              <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <Radio className="h-4 w-4 shrink-0 text-white/70" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium text-white">Streaming Mode</p>
                    <p className="text-xs text-white/50">
                      Use your own streaming API link for playback
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.streamingMode}
                  aria-label="Streaming Mode"
                  onClick={() =>
                    onUpdatePreferences({
                      ...preferences,
                      streamingMode: !preferences.streamingMode,
                    })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                    preferences.streamingMode ? 'bg-[#34C759]' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${
                      preferences.streamingMode ? 'translate-x-[22px]' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <AnimatePresence initial={false}>
                {preferences.streamingMode && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-2.5 px-4 py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="custom-streaming-api-url"
                          className="flex items-center gap-2 text-xs font-medium text-white/85"
                        >
                          <Link2 className="h-3.5 w-3.5 text-white/65" aria-hidden="true" />
                          <span>Streaming API Link</span>
                        </label>
                        {(justSaved || isUrlSaved) && !urlError && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#46D369]">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>Saved</span>
                          </span>
                        )}
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleCommitUrl();
                        }}
                        className="flex items-center gap-2"
                      >
                        <div className="relative min-w-0 flex-1">
                          <input
                            id="custom-streaming-api-url"
                            type="text"
                            inputMode="url"
                            autoComplete="off"
                            spellCheck={false}
                            value={draftUrl}
                            onChange={(e) => handleUrlInputChange(e.target.value)}
                            onBlur={() => {
                              const trimmed = draftUrl.trim();
                              if (trimmed) {
                                const res = validateStreamingUrl(trimmed);
                                if (!res.valid) {
                                  setUrlError(res.error ?? 'Enter a valid domain or URL.');
                                }
                              }
                            }}
                            placeholder="example.com or https://example.com/embed/"
                            className={`w-full rounded-xl bg-black/40 py-2.5 pl-3.5 text-xs text-white placeholder:text-white/35 ring-1 ring-inset transition-colors focus:outline-none focus:ring-2 sm:text-[13px] ${
                              draftUrl ? 'pr-8' : 'pr-3.5'
                            } ${
                              urlError
                                ? 'ring-rose-400/70 focus:ring-rose-400'
                                : 'ring-white/15 focus:ring-white/60'
                            }`}
                          />
                          {draftUrl && (
                            <button
                              type="button"
                              onClick={handleClearStreamingUrl}
                              aria-label="Clear streaming API link"
                              className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-5 w-5 items-center justify-center rounded-full text-white/45 transition-colors hover:bg-white/10 hover:text-white"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>

                        <button
                          type="submit"
                          className="shrink-0 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-white/90 active:scale-[0.98]"
                        >
                          Save
                        </button>
                      </form>

                      {urlError ? (
                        <p className="text-[11px] font-medium text-rose-400">{urlError}</p>
                      ) : moviePreviewUrl && tvPreviewUrl ? (
                        <div className="space-y-0.5 text-[11px] text-white/50 font-mono-tabular">
                          <p className="truncate">Movies → {moviePreviewUrl}</p>
                          <p className="truncate">TV → {tvPreviewUrl}</p>
                        </div>
                      ) : (
                        <p className="text-[11px] leading-relaxed text-white/45">
                          Just enter your domain or base URL — automatically uses /movie/{'{id}'} and /tv/{'{id}'}/{'{season}'}/{'{episode}'}.
                        </p>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>

          {/* Playback & Experience */}
          <section className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
              Playback & Experience
            </h3>
            <div className="divide-y divide-white/10 overflow-hidden rounded-2xl bg-white/[0.05] ring-1 ring-inset ring-white/10">
              {/* Spotlight Auto-Advance */}
              <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <PlayCircle className="h-4 w-4 shrink-0 text-white/70" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium text-white">Spotlight Auto-Advance</p>
                    <p className="text-xs text-white/50">
                      Automatically rotate featured titles
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.autoplayHero}
                  aria-label="Spotlight Auto-Advance"
                  onClick={() =>
                    onUpdatePreferences({
                      ...preferences,
                      autoplayHero: !preferences.autoplayHero,
                    })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                    preferences.autoplayHero ? 'bg-[#34C759]' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${
                      preferences.autoplayHero ? 'translate-x-[22px]' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {/* Captions & Subtitles */}
              <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <Captions className="h-4 w-4 shrink-0 text-white/70" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium text-white">Default Subtitles</p>
                    <p className="text-xs text-white/50">
                      Enable captions automatically in player
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.defaultSubtitles}
                  aria-label="Default Subtitles"
                  onClick={() =>
                    onUpdatePreferences({
                      ...preferences,
                      defaultSubtitles: !preferences.defaultSubtitles,
                    })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                    preferences.defaultSubtitles ? 'bg-[#34C759]' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${
                      preferences.defaultSubtitles ? 'translate-x-[22px]' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {/* Default Quality */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                <div>
                  <p className="text-sm font-medium text-white">Stream Quality</p>
                  <p className="text-xs text-white/50">Preferred playback resolution</p>
                </div>
                <div className="inline-flex items-center rounded-full bg-black/35 p-1 ring-1 ring-inset ring-white/10">
                  {(['Auto', '1080p', '720p'] as StreamQualityPreference[]).map((q) => {
                    const active = preferences.defaultQuality === q;
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() =>
                          onUpdatePreferences({
                            ...preferences,
                            defaultQuality: q,
                          })
                        }
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-white text-[#111111]'
                            : 'text-white/65 hover:text-white'
                        }`}
                      >
                        {q}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Library & History */}
          <section className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
              Library & History
            </h3>
            <div className="divide-y divide-white/10 overflow-hidden rounded-2xl bg-white/[0.05] ring-1 ring-inset ring-white/10">
              <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <Bookmark className="h-4 w-4 shrink-0 text-white/70" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium text-white">My List</p>
                    <p className="text-xs text-white/50">
                      {watchlistCount} {watchlistCount === 1 ? 'title' : 'titles'} saved on this
                      device
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={watchlistCount === 0}
                  onClick={onClearWatchlist}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85 transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <History className="h-4 w-4 shrink-0 text-white/70" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium text-white">Recent Searches</p>
                    <p className="text-xs text-white/50">
                      {recentCount} recent {recentCount === 1 ? 'query' : 'queries'} stored
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={recentCount === 0}
                  onClick={handleClearRecentSearches}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85 transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              </div>
            </div>
          </section>

          {/* Tools */}
          <section className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
              Developer
            </h3>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenExplorer();
              }}
              className="flex w-full items-center justify-between rounded-2xl bg-white/[0.05] px-4 py-3.5 text-left ring-1 ring-inset ring-white/10 transition-colors hover:bg-white/[0.1]"
            >
              <div className="flex items-center gap-3">
                <Code2 className="h-4 w-4 shrink-0 text-white/70" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-white">GraphQL API Explorer</p>
                  <p className="text-xs text-white/50">
                    Inspect live TMDB & catalog GraphQL queries
                  </p>
                </div>
              </div>
              <span className="text-xs font-medium text-white/60">Open</span>
            </button>
          </section>
        </div>
      </motion.div>
    </div>
  );
}
