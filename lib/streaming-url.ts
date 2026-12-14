import type { MediaType } from './types';

export interface StreamingUrlValidation {
  valid: boolean;
  normalized: string;
  error?: string;
}

const TOKEN_TEST_PATTERN = /\{(tmdb_?id|id|type|media_?type|season|s|episode|e)\}/i;
const TOKEN_REPLACE_PATTERN = /\{(tmdb_?id|id|type|media_?type|season|s|episode|e)\}/gi;
const LOCALHOST_OR_IP_PORT = /^(localhost|\d{1,3}(?:\.\d{1,3}){3}):\d+(?:[/?#]|$)/i;
const EXPLICIT_SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

export function validateStreamingUrl(raw: string): StreamingUrlValidation {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }

  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      error: 'URL cannot contain spaces.',
    };
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (EXPLICIT_SCHEME.test(candidate) && !LOCALHOST_OR_IP_PORT.test(candidate)) {
      return {
        valid: false,
        normalized: trimmed,
        error: 'Use a domain (example.com) or http(s):// URL.',
      };
    }
    const protocol = LOCALHOST_OR_IP_PORT.test(candidate) || /^localhost(?:[/?#]|$)/i.test(candidate)
      ? 'http://'
      : 'https://';
    candidate = `${protocol}${candidate.replace(/^\/+/, '')}`;
  }

  const testCandidate = candidate.replace(TOKEN_REPLACE_PATTERN, '123');
  try {
    const parsed = new URL(testCandidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        normalized: trimmed,
        error: 'Use a domain (example.com) or http(s):// URL.',
      };
    }
    const host = parsed.hostname;
    const isValidHost =
      host === 'localhost' ||
      host.startsWith('[') ||
      (host.includes('.') && !host.startsWith('.') && !host.endsWith('.'));
    if (!host || !isValidHost) {
      return {
        valid: false,
        normalized: trimmed,
        error: 'Enter a valid domain (example.com) or streaming URL.',
      };
    }
    return { valid: true, normalized: candidate };
  } catch {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Enter a valid domain (example.com) or streaming URL.',
    };
  }
}

export function buildCustomStreamUrl(
  templateOrBase: string,
  params: {
    tmdbId: number;
    mediaType: MediaType;
    seasonNumber?: number | null;
    episodeNumber?: number | null;
  }
): string | null {
  const validation = validateStreamingUrl(templateOrBase);
  if (!validation.valid || !validation.normalized) return null;

  const raw = validation.normalized;
  const typeSlug = params.mediaType === 'SERIES' ? 'tv' : 'movie';
  const season = String(
    params.seasonNumber && params.seasonNumber > 0 ? params.seasonNumber : 1
  );
  const episode = String(
    params.episodeNumber && params.episodeNumber > 0 ? params.episodeNumber : 1
  );
  const tmdb = String(params.tmdbId);

  if (TOKEN_TEST_PATTERN.test(raw)) {
    return raw.replace(TOKEN_REPLACE_PATTERN, (_, key: string) => {
      const lower = key.toLowerCase();
      if (lower === 'tmdbid' || lower === 'tmdb_id' || lower === 'id') return tmdb;
      if (lower === 'type' || lower === 'mediatype' || lower === 'media_type') return typeSlug;
      if (lower === 'season' || lower === 's') return season;
      if (lower === 'episode' || lower === 'e') return episode;
      return '';
    });
  }

  if (raw.endsWith('=')) {
    if (params.mediaType === 'SERIES' && !raw.toLowerCase().includes('season')) {
      return `${raw}${tmdb}&s=${season}&e=${episode}`;
    }
    return `${raw}${tmdb}`;
  }

  if (raw.includes('?')) {
    const sep = raw.endsWith('?') || raw.endsWith('&') ? '' : '&';
    if (params.mediaType === 'SERIES') {
      return `${raw}${sep}type=tv&tmdbId=${tmdb}&season=${season}&episode=${episode}`;
    }
    return `${raw}${sep}type=movie&tmdbId=${tmdb}`;
  }

  const base = raw.replace(/\/+$/, '');
  const pathname = new URL(base).pathname.toLowerCase();
  if (params.mediaType === 'SERIES') {
    if (pathname.endsWith('/tv')) {
      return `${base}/${tmdb}/${season}/${episode}`;
    }
    return `${base}/tv/${tmdb}/${season}/${episode}`;
  }

  if (pathname.endsWith('/movie')) {
    return `${base}/${tmdb}`;
  }
  return `${base}/movie/${tmdb}`;
}

export function isDirectVideoStream(url: string): boolean {
  return /\.(mp4|webm|ogg)(\?|#|$)/i.test(url);
}
