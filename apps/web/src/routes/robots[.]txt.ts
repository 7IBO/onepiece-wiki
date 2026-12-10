/**
 * `/robots.txt`. The rules live in `server/sitemap.ts`,
 * imported inside the handler so `bun:sqlite` never enters the
 * browser graph.
 */
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: async () => {
        const { renderRobots } = await import('../../server/sitemap');
        return new Response(renderRobots(), {
          headers: {
            'content-type': 'text/plain; charset=utf-8',
            'cache-control': 'public, max-age=3600, s-maxage=3600',
          },
        });
      },
    },
  },
});
