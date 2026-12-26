/** `/robots.txt`: the rules live in `server/sitemap.ts`. */
import { renderRobots } from '../../../server/sitemap';

export function GET(): Response {
  return new Response(renderRobots(), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
