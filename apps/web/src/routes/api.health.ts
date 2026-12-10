/**
 * `GET /api/health` for the Better Stack probe « OnePiece.wiki · santé »
 * (/docs/MONITORING.md): 200 with `"ok":true` when the corpus answers,
 * 503 with `"ok":false` otherwise. Never cached, so each probe reaches a
 * function and a hang shows as a probe timeout.
 */
import { createFileRoute } from '@tanstack/react-router';

const HEADERS = { 'content-type': 'application/json', 'cache-control': 'no-store' };

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async (): Promise<Response> => {
        // Dynamic: `bun:sqlite` must never enter the browser graph.
        const { readHealth } = await import('../../server/health');
        const health = readHealth();
        return new Response(JSON.stringify(health), {
          status: health.ok ? 200 : 503,
          headers: HEADERS,
        });
      },
    },
  },
});
