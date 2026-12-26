/**
 * The palette's search: the same search as `/search`, gated at the
 * position the request's cookie carries, so a hit past it is never sent.
 * Private to the reader: it varies with their cookie.
 */
import { buildSearchView } from '../../../../server/search';
import { toPaletteAnswer } from '../../../lib/palette';
import { readReader } from '../../../lib/reader';

export async function GET(request: Request): Promise<Response> {
  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 120);
  const reader = await readReader();
  const view = q === ''
    ? { query: '', results: [], approximate: false, truncated: false }
    : await buildSearchView(q, reader.locale, reader.gate);
  return Response.json(toPaletteAnswer(view), {
    headers: { 'cache-control': 'private, no-store' },
  });
}
