/**
 * `/sitemap.xml`. Computed per request because the list
 * opens in steps by date (`SITEMAP_OPENING`, server/sitemap.ts); an
 * hour of cache keeps that cheap without holding a day's step back.
 */
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async () => {
        const { renderSitemap, sitemapPaths } = await import('../../server/sitemap');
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
