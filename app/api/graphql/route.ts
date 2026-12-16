import { NextRequest, NextResponse } from 'next/server';
import { executeGraphQLQuery } from '@/lib/graphql-schema';

const MAX_QUERY_LENGTH = 24000;
const MAX_BODY_BYTES = 65536;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 120;
const RATE_LIMIT_MAX_KEYS = 2000;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __kflowGraphqlRateLimits?: Map<string, RateLimitBucket>;
};

const rateLimitBuckets =
  globalForRateLimit.__kflowGraphqlRateLimits ??
  (globalForRateLimit.__kflowGraphqlRateLimits = new Map<string, RateLimitBucket>());

function getClientKey(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 128);
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 128);
  return 'local-client';
}

function checkRateLimit(clientKey: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const existing = rateLimitBuckets.get(clientKey);

  if (!existing || existing.resetAt <= now) {
    if (rateLimitBuckets.size >= RATE_LIMIT_MAX_KEYS) {
      for (const [k, bucket] of rateLimitBuckets.entries()) {
        if (bucket.resetAt <= now) rateLimitBuckets.delete(k);
        if (rateLimitBuckets.size < RATE_LIMIT_MAX_KEYS) break;
      }
      while (rateLimitBuckets.size >= RATE_LIMIT_MAX_KEYS) {
        const oldest = rateLimitBuckets.keys().next().value;
        if (!oldest) break;
        rateLimitBuckets.delete(oldest);
      }
    }
    rateLimitBuckets.set(clientKey, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });
    return { allowed: true, retryAfterSec: 0 };
  }

  existing.count += 1;
  if (existing.count > RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function sanitizeVariables(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    clean[key] = value;
  }
  return clean;
}

export async function POST(req: NextRequest) {
  try {
    const clientKey = getClientKey(req);
    const rate = checkRateLimit(clientKey);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          errors: [
            {
              message: `Too many requests. Please wait ${rate.retryAfterSec}s before retrying.`,
            },
          ],
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rate.retryAfterSec),
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    const contentLength = Number(req.headers.get('content-length') || '0');
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return NextResponse.json(
        { errors: [{ message: 'Request payload exceeds maximum permitted size.' }] },
        { status: 413 }
      );
    }

    const rawText = await req.text();
    if (rawText.length > MAX_BODY_BYTES) {
      return NextResponse.json(
        { errors: [{ message: 'Request payload exceeds maximum permitted size.' }] },
        { status: 413 }
      );
    }

    const body = JSON.parse(rawText) as {
      query?: unknown;
      variables?: unknown;
      operationName?: unknown;
    };

    if (!body || typeof body.query !== 'string' || body.query.trim().length === 0) {
      return NextResponse.json(
        { errors: [{ message: 'A non-empty GraphQL query string is required.' }] },
        { status: 400 }
      );
    }

    if (body.query.length > MAX_QUERY_LENGTH) {
      return NextResponse.json(
        { errors: [{ message: 'GraphQL query exceeds maximum permitted length.' }] },
        { status: 400 }
      );
    }

    if (/\b__(?:schema|type)\b/.test(body.query)) {
      return NextResponse.json(
        { errors: [{ message: 'Schema introspection queries are disabled.' }] },
        { status: 400 }
      );
    }

    const variables = sanitizeVariables(body.variables);

    const operationName =
      typeof body.operationName === 'string'
        ? body.operationName.slice(0, 128)
        : undefined;

    const result = await executeGraphQLQuery(body.query, variables, operationName);

    return NextResponse.json(result, {
      status: result.errors && !result.data ? 400 : 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { errors: [{ message: 'Invalid JSON request payload.' }] },
      { status: 400 }
    );
  }
}
