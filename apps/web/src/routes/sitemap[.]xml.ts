/**
 * `/sitemap.xml`. Computed per request because the list
 * opens in steps by date (`SITEMAP_OPENING`, server/sitemap.ts); an
 * hour of cache keeps that cheap without holding a day's step back.
 * Until launch (`SITEMAP_OPENING.start` is null) it answers 404.
 */
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async () => {
        const { isSitemapOpen, renderSitemap, sitemapPaths } = await import('../../server/sitemap');
        if (!isSitemapOpen()) return new Response('Not found', { status: 404 });
        return new Response(renderSitemap(await sitemapPaths()), {
          headers: {
            'content-type': 'application/xml; charset=utf-8',
            'cache-control': 'public, max-age=3600, s-maxage=3600',
          },
        });
      },
    },
  },
});
