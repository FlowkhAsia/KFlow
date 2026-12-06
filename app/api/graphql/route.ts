import { NextRequest, NextResponse } from 'next/server';
import { executeGraphQLQuery } from '@/lib/graphql-schema';

const MAX_QUERY_LENGTH = 24000;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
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

    const variables =
      body.variables && typeof body.variables === 'object' && !Array.isArray(body.variables)
        ? (body.variables as Record<string, unknown>)
        : undefined;

    const operationName =
      typeof body.operationName === 'string' ? body.operationName : undefined;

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
