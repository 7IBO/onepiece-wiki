import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MAX_BODY_BYTES } from '../body-limit.ts';
import { handleApiRequest } from '../server.ts';

const SERVER = readFileSync(join(import.meta.dir, '..', 'server.ts'), 'utf8');
const ENTITIES = join(import.meta.dir, '../../../../data/universes/one-piece/entities');

/** Every route that writes, as `server.ts` documents them. */
const ROUTES = [
  '/api/auth/anonymous',
  '/api/uploads/presign',
  '/api/entities/character',
  '/api/entities/character/nami',
  '/api/entities/character/nami/narrative',
  '/api/entities/character/nami/incoming/member-of',
  '/api/sources/manga-chapter/1/cast',
  '/api/admin/promote',
  '/api/admin/reject',
  '/api/admin/console-test',
];

/** A body sent in pieces, which announces no size. */
function streamed(bytes: number): ReadableStream<Uint8Array> {
  let left = bytes;
  return new ReadableStream({
    pull(controller) {
      if (left <= 0) return controller.close();
      controller.enqueue(new Uint8Array(Math.min(left, 64_000)).fill(32));
      left -= 64_000;
    },
  });
}

const post = (path: string, body: string | ReadableStream<Uint8Array>): Promise<Response> =>
  handleApiRequest(new Request(`http://localhost${path}`, { method: 'POST', body }));

describe('the size of a write', () => {
  test('every documented write route is in the list', () => {
    const documented = [...SERVER.matchAll(/^ \* {1,3}POST (\/api\/\S+)/gm)].map(([, path]) =>
      path!.replace(':type/:slug/cast', 'manga-chapter/1/cast').replace(':type', 'character')
        .replace(':slug', 'nami').replace(':relationType', 'member-of')
    );
    expect(documented.length).toBeGreaterThan(7);
    expect(documented.filter((p) => !ROUTES.includes(p) && !p.endsWith('/sign-out'))).toEqual([]);
  });

  for (const path of ROUTES) {
    test(`${path} refuses a body too large, announced or not`, async () => {
      expect((await post(path, ' '.repeat(MAX_BODY_BYTES + 1))).status).toBe(413);
      expect((await post(path, streamed(MAX_BODY_BYTES + 1))).status).toBe(413);
    });
  }

  test('a body within the limit reaches its route whole', async () => {
    const res = await post('/api/auth/anonymous', JSON.stringify({ nickname: 'x' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ nickname: 'x' });
  });

  test('the largest entity of the corpus passes, ten times over', () => {
    const largest = Math.max(
      ...readdirSync(ENTITIES, { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.json')).map((f) => statSync(join(ENTITIES, f)).size),
    );
    expect(largest * 10).toBeLessThan(MAX_BODY_BYTES);
  });
});
