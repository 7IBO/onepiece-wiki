/** What leaves the server of an image, read on the real artifact: nothing early, nothing once switched off. */
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ProgressCursor } from '../progress.ts';
import type { EntityView } from '../views.ts';

const DB_PATH = resolve(import.meta.dir, '../../../../dist/onepiece.db');
// Cut from a cover, as he is from ch. 1; then as drawn after the timeskip,
// so from ch. 598. Crocodile as he debuts, ch. 126.
const EARLY = 'portrait-monkey-d-luffy-volume-27';
const LUFFY = 'portrait-monkey-d-luffy';
const LATE = /portrait-monkey-d-luffy-(?!volume)/;
const CROCODILE = 'portrait-crocodile';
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
    const early = await page('character', 'monkey-d-luffy', cursor(597));
    expect(early.image?.url).toContain(EARLY);
    expect(JSON.stringify(early)).not.toMatch(LATE);
    const late = await page('character', 'monkey-d-luffy', cursor(598));
    expect(late.image?.url).toMatch(LATE);
    expect(late.images[0]?.shows.slug).toBe('monkey-d-luffy');
    expect(late.images[0]?.since?.slug).toBe('598');
  });

  test('a page shows the portraits of its crew beside its own', async () => {
    const crew = await page('crew', 'straw-hat-pirates', cursor(700));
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
    expect(await of('crews', 'straw-hat-pirates', cursor(700))).toMatch(
      new RegExp(`^[^,]*${LUFFY}`),
    );
    expect(await of('devil-fruits', 'gomu-gomu-no-mi', cursor(700))).toContain(LUFFY);
    // Nobody is shown before the chapter that opens their image.
    const first = await of('crews', 'straw-hat-pirates', cursor(1));
    expect(first).toContain(EARLY);
    expect(first).not.toContain('zoro');
    expect(await of('crews', 'straw-hat-pirates', cursor(580))).not.toMatch(LATE);
  });

  test('with no position, a fruit is what it was thought to be when it was first seen', async () => {
    const { buildTypeListView } = await import('../views.ts');
    const list = await buildTypeListView('devil-fruits', 'en');
    const gomu = list?.items.find((item) => item.slug === 'gomu-gomu-no-mi');
    expect(gomu?.secondary).toBe('Paramecia');
    // The filter reads the same moment: under another class it would tell what comes later.
    expect(Object.values(gomu?.facets ?? {})).not.toContain('mythical_zoan');
    expect(Object.values(gomu?.facets ?? {})).toContain('paramecia');
  });

  test('the switch sends no image and no address of one', async () => {
    process.env['WORK_IMAGES'] = 'off';
    const { buildTypeListView } = await import('../views.ts');
    const { buildImageCredits, homeImage } = await import('../images.ts');
    const { getCatalogue } = await import('../catalogue.ts');
    const sent = JSON.stringify([
      await page('character', 'monkey-d-luffy', cursor(1100)),
      await buildTypeListView('characters', 'en', cursor(1100)),
      await buildTypeListView('crews', 'en', cursor(1100)),
      buildImageCredits(),
      homeImage(await getCatalogue(), cursor(1100), 'en', String),
    ]);
    expect(sent).not.toContain(LUFFY);
    expect(sent).not.toContain('assets.one-piece.wiki');
  });

  test('an image has no page and no list: either would give its address away', async () => {
    const { buildEntityView, buildTypeListView } = await import('../views.ts');
    expect(await buildEntityView('images', LUFFY, 'en')).toBeNull();
    expect(await buildTypeListView('images', 'en')).toBeNull();
  });

  test('a reader without a position gets no image later than the first sight of a page', async () => {
    const { buildTypeListView } = await import('../views.ts');
    const list = JSON.stringify(await buildTypeListView('characters', 'en'));
    expect(list).toContain(EARLY);
    expect(list).not.toMatch(LATE);
    expect(list).toContain('portrait-boa-hancock');
    expect(JSON.stringify(await buildTypeListView('characters', 'en', cursor(598)))).toMatch(LATE);
  });

  test('dated by a volume, an image waits for its last chapter; undated, it is never sent', async () => {
    const { resolveEntityImage } = await import('../images.ts');
    const { getCatalogue } = await import('../catalogue.ts');
    const db = await import('../db.ts');
    const cat = await getCatalogue();
    const image = db.getEntityById(`image:${CROCODILE}`)!;
    const at = (since: string | null, manga: number): boolean => {
      const properties = { ...(image.data['properties'] as Record<string, unknown>) };
      if (since === null) delete properties['spoiler_since'];
      else properties['spoiler_since'] = { value: since };
      const row = { ...image, data: { ...image.data, properties } };
      const spy = spyOn(db, 'getEntityById').mockReturnValue(row);
      const edges = db.listRelationsFrom('character:crocodile');
      const found = resolveEntityImage(
        'character:crocodile',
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

  test('the home shows the last volume read through, the first one without a position', async () => {
    const { homeImage } = await import('../images.ts');
    const { getCatalogue } = await import('../catalogue.ts');
    const cat = await getCatalogue();
    const cover = (at: ProgressCursor): string | undefined =>
      homeImage(cat, at, 'en', (n) => `Volume ${n}`)?.alt;
    expect(cover({ manga: null, anime: null })).toBe('Volume 1');
    expect(cover(cursor(7))).toBe('Volume 1');
    expect(cover(cursor(602))).toBe('Volume 60');
    expect(cover(cursor(603))).toBe('Volume 61');
  });
});
