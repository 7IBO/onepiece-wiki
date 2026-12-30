/** What leaves the server of an image, read on the real artifact: nothing early, nothing once switched off. */
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ProgressCursor } from '../progress.ts';
import type { EntityView } from '../views.ts';

const DB_PATH = resolve(import.meta.dir, '../../../../dist/onepiece.db');
const LUFFY = 'luffy-primary-portrait';
const GROUP = 'straw-hats-group';
const cursor = (manga: number): ProgressCursor => ({ manga, anime: null });

async function page(type: string, slug: string, at: ProgressCursor): Promise<EntityView> {
  const { buildEntityView } = await import('../views.ts');
  const view = await buildEntityView(type, slug, 'en', at);
  if (view === null || view.kind !== 'entity') throw new Error(`${type}:${slug} is not open`);
  return view;
}

describe.skipIf(!existsSync(DB_PATH))('images (real artifact)', () => {
  const before = process.env['WORK_IMAGES'];
  beforeEach(() => {
    process.env['WORK_IMAGES'] = 'on';
  });
  afterEach(() => {
    if (before === undefined) delete process.env['WORK_IMAGES'];
    else process.env['WORK_IMAGES'] = before;
  });

  test('an image is sent from its chapter on, never before, on the page and in its band', async () => {
    const early = await page('crew', 'straw-hat-pirates', cursor(50));
    expect(early.image).toBeNull();
    expect(JSON.stringify(early)).not.toContain(GROUP);
    const late = await page('crew', 'straw-hat-pirates', cursor(96));
    expect(late.image?.url).toContain(GROUP);
    expect(late.images[0]?.since?.slug).toBe('96');
  });

  test('a page puts its portrait first, and shows the portraits of its crew beside its own', async () => {
    const luffy = await page('character', 'monkey-d-luffy', cursor(100));
    expect(luffy.image?.url).toContain(LUFFY);
    expect(luffy.images[0]?.shows.slug).toBe('monkey-d-luffy');
    const crew = await page('crew', 'straw-hat-pirates', cursor(100));
    expect(crew.images.map((image) => image.shows.slug)).toContain('monkey-d-luffy');
    expect(new Set(crew.images.map((image) => image.url)).size).toBe(crew.images.length);
  });

  test('a crew and a fruit show who is there at that chapter, the captain first', async () => {
    const { buildTypeListView } = await import('../views.ts');
    const of = async (type: string, slug: string, at: ProgressCursor): Promise<string> => {
      const list = await buildTypeListView(type, 'en', at);
      const item = list?.items.find((candidate) => candidate.slug === slug);
      return JSON.stringify(item?.faces ?? null);
    };
    expect(await of('crews', 'straw-hat-pirates', cursor(100))).toStartWith('[{"url":');
    expect(await of('crews', 'straw-hat-pirates', cursor(100))).toContain(LUFFY);
    expect(await of('devil-fruits', 'gomu-gomu-no-mi', cursor(100))).toContain(LUFFY);
    // Nobody is shown before the chapter that opens their image.
    expect(await of('crews', 'straw-hat-pirates', cursor(1))).toBe('[]');
  });

  test('the switch sends no image and no address of one', async () => {
    process.env['WORK_IMAGES'] = 'off';
    const { buildTypeListView } = await import('../views.ts');
    const { buildImageCredits } = await import('../images.ts');
    const sent = JSON.stringify([
      await page('character', 'monkey-d-luffy', cursor(1100)),
      await buildTypeListView('characters', 'en', cursor(1100)),
      await buildTypeListView('crews', 'en', cursor(1100)),
      buildImageCredits(),
    ]);
    expect(sent).not.toContain(LUFFY);
    expect(sent).not.toContain(GROUP);
  });

  test('an image has no page and no list: either would give its address away', async () => {
    const { buildEntityView, buildTypeListView } = await import('../views.ts');
    expect(await buildEntityView('images', LUFFY, 'en')).toBeNull();
    expect(await buildTypeListView('images', 'en')).toBeNull();
  });

  test('a reader without a position gets no image later than the first sight of a page', async () => {
    const { buildTypeListView } = await import('../views.ts');
    const list = JSON.stringify(await buildTypeListView('crews', 'en'));
    expect(list).not.toContain(GROUP);
    expect(JSON.stringify(await buildTypeListView('crews', 'en', cursor(96)))).toContain(GROUP);
    expect(JSON.stringify(await buildTypeListView('characters', 'en'))).toContain(LUFFY);
  });

  test('dated by a volume, an image waits for its last chapter; undated, it is never sent', async () => {
    const { resolveEntityImage } = await import('../images.ts');
    const { getCatalogue } = await import('../catalogue.ts');
    const db = await import('../db.ts');
    const cat = await getCatalogue();
    const image = db.getEntityById(`image:${GROUP}`)!;
    const at = (since: string | null, manga: number): boolean => {
      const properties = { ...(image.data['properties'] as Record<string, unknown>) };
      if (since === null) delete properties['spoiler_since'];
      else properties['spoiler_since'] = { value: since };
      const row = { ...image, data: { ...image.data, properties } };
      const spy = spyOn(db, 'getEntityById').mockReturnValue(row);
      const edges = db.listRelationsFrom('crew:straw-hat-pirates');
      const found = resolveEntityImage(
        'crew:straw-hat-pirates',
        edges,
        cat,
        cursor(manga),
        null,
        'en',
        'x',
      );
      spy.mockRestore();
      return found !== null;
    };
    expect(at('volume:103', 1044)).toBe(false);
    expect(at('volume:103', 1100)).toBe(true);
    expect(at(null, 1100)).toBe(false);
  });
});
