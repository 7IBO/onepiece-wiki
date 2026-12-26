/**
 * `/sitemap.xml`. Computed per request because the list opens in steps
 * by date (`SITEMAP_OPENING`, server/sitemap.ts); an hour of cache keeps
 * that cheap without holding a day's step back. Until launch it answers
 * 404.
 */
import { isSitemapOpen, renderSitemap, sitemapPaths } from '../../../server/sitemap';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  if (!isSitemapOpen()) return new Response('Not found', { status: 404 });
  return new Response(renderSitemap(await sitemapPaths()), {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
