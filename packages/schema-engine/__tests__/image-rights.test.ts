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
    expect(imageFaults('image:a', image({ ...credited, source_url: 'a book' }))).toHaveLength(1);
  });
});
