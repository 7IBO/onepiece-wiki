/**
 * The scale of arcs the position sheet names a chapter with. It is the
 * question the reader answers, not content gated by their position:
 * the same for everyone, and fixed for a deployment.
 */
import { progressPicker } from '../../../lib/nav';

export async function GET(request: Request): Promise<Response> {
  const locale = new URL(request.url).searchParams.get('locale') === 'en' ? 'en' : 'fr';
  return Response.json(await progressPicker(locale), {
    headers: { 'cache-control': 'public, max-age=3600, s-maxage=86400' },
  });
}
