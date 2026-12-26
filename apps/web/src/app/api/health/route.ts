/** The probe's answer: 200 with the corpus' last chapter and episode, 503 when the database cannot be read. */
import { readHealth } from '../../../../server/health';

export const dynamic = 'force-dynamic';

export function GET(): Response {
  const health = readHealth();
  return Response.json(health, {
    status: health.ok ? 200 : 503,
    headers: { 'cache-control': 'no-store' },
  });
}
