/** The probe's answer: 200 with the corpus' last chapter and episode, 503 when the database cannot be read. */
import { keepAlive } from '@onepiece-wiki/console-errors';
import { readHealth } from '../../../../server/health';

export const dynamic = 'force-dynamic';

export function GET(): Response {
  // The probe calls this route every few minutes, pages or not: the
  // console's daily ping rides on it, as on every page.
  keepAlive();
  const health = readHealth();
  return Response.json(health, {
    status: health.ok ? 200 : 503,
    headers: { 'cache-control': 'no-store' },
  });
}
