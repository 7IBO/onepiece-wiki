import { describe, expect, test } from 'bun:test';
import { imageFaults } from '../src/image-rights.ts';

const image = (properties: Record<string, string>): unknown => ({
  properties: Object.fromEntries(
    Object.entries(properties).map(([id, value]) => [id, { value }]),
  ),
});
const credited = {
  rights_holder: 'Eiichiro Oda / Shueisha',
  source_url: 'https://mangadex.org/title/x',
  license: 'official-shueisha',
};

describe('what an image must say before it goes online', () => {
  test('a rights holder, a source and a settled licence pass', () => {
    expect(imageFaults('image:a', image(credited))).toEqual([]);
  });

  test('each missing one is named', () => {
    expect(imageFaults('image:a', image({ license: 'unverified-external' }))).toEqual([
      'image:a: no rights_holder',
      'image:a: no source_url',
      'image:a: unverified-external',
    ]);
    for (const source_url of ['a book', 'javascript:alert(1)']) {
      expect(imageFaults('image:a', image({ ...credited, source_url }))).toHaveLength(1);
    }
  });
});

test('the list of imported files and the images say the same thing', async () => {
  const root = new URL('../../../data/', import.meta.url).pathname;
  const listed = Object.keys(await Bun.file(`${root}import/images.json`).json()).sort();
  const imported: string[] = [];
  for await (
    const file of new Bun.Glob('{portrait,cover-volume}-*.json').scan(
      `${root}universes/one-piece/entities/image`,
    )
  ) {
    const image = await Bun.file(`${root}universes/one-piece/entities/image/${file}`).json();
    const url = image.properties.url[0]?.value ?? image.properties.url.value;
    imported.push(new URL(url).pathname.slice(1));
  }
  expect(imported.sort()).toEqual(listed);
});
