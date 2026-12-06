'use client';

import { Play, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { runGraphQLRequest } from '@/lib/graphql-client';
import type { GraphQLTrace } from '@/lib/types';

interface GraphQLInspectorDrawerProps {
  latestTrace: GraphQLTrace | null;
  onClose: () => void;
}

const DEFAULT_CUSTOM_QUERY = `query SingleTripCatalog($region: String = "ALL", $mediaType: String = "ALL") {
  streamingPage(region: $region, mediaType: $mediaType, sortBy: "RATING") {
    dataSource
    resolvedInMs
    totalCount
    movies {
      id
      mediaType
      title
      releaseYear
      seasonsCount
      voteAverage
      watchAvailability {
        flatrate {
          providerName
        }
      }
    }
  }
}`;

export default function GraphQLInspectorDrawer({
  latestTrace,
  onClose,
}: GraphQLInspectorDrawerProps) {
  const [customQuery, setCustomQuery] = useState(latestTrace?.query || DEFAULT_CUSTOM_QUERY);
  const [customVars, setCustomVars] = useState(
    JSON.stringify(latestTrace?.variables ?? { region: 'ALL', mediaType: 'ALL' }, null, 2)
  );
  const [output, setOutput] = useState<string>(
    latestTrace ? JSON.stringify(latestTrace.responsePreview, null, 2) : ''
  );
  const [execError, setExecError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handleRunCustomQuery() {
    setIsRunning(true);
    setExecError(null);
    try {
      const parsedVars = customVars.trim()
        ? (JSON.parse(customVars) as Record<string, unknown>)
        : {};
      const { data } = await runGraphQLRequest<Record<string, unknown>>(
        customQuery,
        parsedVars,
        'InspectorQuery'
      );
      setOutput(JSON.stringify(data, null, 2));
    } catch (err) {
      setExecError(err instanceof Error ? err.message : 'Query execution failed.');
    } finally {
      setIsRunning(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="GraphQL API Explorer"
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col border-l border-white/12 bg-[#09090B]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              GraphQL Single-Query Explorer
            </h2>
            <p className="text-xs text-zinc-400">
              Endpoint: /api/graphql ·{' '}
              {latestTrace
                ? `Last operation: ${latestTrace.operationName} (${latestTrace.resolvedInMs} ms)`
                : 'Initial render hydrated via Node.js SSR'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close GraphQL Explorer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-zinc-200 ring-1 ring-inset ring-white/18 backdrop-blur-md transition-all hover:bg-white/20 hover:text-white active:scale-95"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-6">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor="gql-query-input" className="text-xs font-medium text-zinc-300">
                GraphQL Query
              </label>
              <button
                type="button"
                onClick={() => void handleRunCustomQuery()}
                disabled={isRunning}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[#111111] shadow-sm transition-all hover:bg-white/90 active:scale-[0.97] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>{isRunning ? 'Running...' : 'Execute Query'}</span>
              </button>
            </div>
            <textarea
              id="gql-query-input"
              rows={9}
              value={customQuery}
              onChange={(e) => setCustomQuery(e.target.value)}
              className="w-full rounded-lg border border-white/12 bg-[#181818] p-3.5 text-xs font-mono text-zinc-100 focus:border-[#E50914] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="gql-vars-input" className="mb-2 block text-xs font-medium text-zinc-300">
              Variables (JSON)
            </label>
            <textarea
              id="gql-vars-input"
              rows={3}
              value={customVars}
              onChange={(e) => setCustomVars(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-[#111114] p-3.5 text-xs font-mono text-zinc-100 focus:border-rose-500 focus:outline-none"
            />
          </div>

          {execError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
              {execError}
            </div>
          )}

          <div className="flex-1">
            <p className="mb-2 text-xs font-medium text-zinc-300">JSON Response Payload</p>
            <pre className="max-h-72 overflow-auto rounded-xl border border-white/10 bg-[#111114] p-4 text-xs font-mono text-zinc-300">
              {output || 'Click "Execute Query" to run a live GraphQL request against /api/graphql.'}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
