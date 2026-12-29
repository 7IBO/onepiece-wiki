/**
 * The pages a reader opens first, the Straw Hats', told as the story
 * tells them: who a character is known as, and what they are worth, at a
 * given chapter. Read on the real artifact, not a fixture.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildSearchView } from '../search.ts';
import { buildEntityView, EMPTY_CURSOR } from '../views.ts';

const hasArtifact = existsSync(resolve(import.meta.dir, '../../../../dist/onepiece.db'));

async function characterAt(slug: string, manga: number) {
  const page = await buildEntityView('character', slug, 'en', { manga, anime: null });
  const view = page?.kind === 'entity' ? page : null;
  const box = (id: string): string | undefined =>
    view?.infobox.find((row) => row.id === id)?.entry.display;
  return { view, name: view?.name, box };
}

describe.skipIf(!hasArtifact)('the crew, as the story tells it', () => {
  test('Robin is Miss All Sunday until chapter 177', async () => {
    const before = await characterAt('nico-robin', 176);
    expect(before.name).toBe('Miss All Sunday');
    expect(JSON.stringify(before.view?.infobox)).not.toContain('Nico Robin');
    expect((await characterAt('nico-robin', 177)).name).toBe('Nico Robin');
  });

  test('the search does not find them by a name to come', async () => {
    const found = async (query: string, manga: number): Promise<string> =>
      JSON.stringify(await buildSearchView(query, 'en', { manga, anime: null }));
    expect(await found('robin', 176)).not.toContain('character:nico-robin');
    expect(await found('robin', 177)).toContain('character:nico-robin');
    expect(await found('kuro', 25)).not.toContain('character:kuro');
    expect(await found('klahadore', 25)).toContain('character:kuro');
  });

  test('Kuro is Klahadore until chapter 26', async () => {
    expect((await characterAt('kuro', 25)).name).toBe('Klahadore');
    expect((await characterAt('kuro', 26)).name).toBe('Kuro');
  });

  test('the box says the name of the title, not a later alias', async () => {
    const brook = await characterAt('brook', 1202);
    expect(brook.name).toBe('Brook');
    expect(brook.box('name')).toBe('Brook');
    const names = brook.view?.properties.find((p) => p.id === 'name')?.entries ?? [];
    expect(names.map((entry) => entry.display)).toContain('Demon King Satan-sama');
  });

  test('a bounty waits for the chapter that shows it', async () => {
    const at = async (n: number) => (await characterAt('monkey-d-luffy', n)).box('bounty');
    expect(await at(95)).toBeUndefined();
    expect(await at(96)).toContain('30M');
    expect(await at(800)).toContain('500M');
    expect(await at(902)).toContain('500M');
    expect(await at(903)).toContain('1.5B');
  });

  test('the ten Straw Hats have a page', async () => {
    const crew = await buildEntityView('crew', 'straw-hat-pirates', 'en', EMPTY_CURSOR);
    expect(crew).not.toBeNull();
    for (const slug of ['nico-robin', 'franky', 'brook', 'jinbe', 'tony-tony-chopper']) {
      expect(await buildEntityView('character', slug, 'en', EMPTY_CURSOR)).not.toBeNull();
    }
  });
});
