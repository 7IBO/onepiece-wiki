import { describe, expect, test } from 'bun:test';
import { countLabel, numberedTitle, rankLabel, refLabel } from '../refs';

const chip = (type: string, slug: string, name: string) => ({
  id: `${type}:${slug}`,
  type,
  urlSegment: type,
  typeLabel: type,
  slug,
  name,
});

describe('how a page is referred to', () => {
  test('a chapter, an episode and a volume by their number', () => {
    expect(refLabel(chip('manga-chapter', '69', 'Arlong Park') as never, 'fr')).toBe('ch. 69');
    expect(refLabel(chip('anime-episode', '31', 'x') as never, 'fr')).toBe('ép. 31');
    expect(refLabel(chip('volume', '8', "I Won't Die") as never, 'fr')).toBe('tome 8');
    expect(refLabel(chip('arc', 'arlong-park', 'Arlong Park') as never, 'fr')).toBe('Arlong Park');
  });

  test('a numbered page is titled by its number', () => {
    expect(numberedTitle('manga-chapter', 69, 'fr')).toBe('Chapitre 69');
    expect(numberedTitle('volume', 8, 'en')).toBe('Volume 8');
    expect(numberedTitle('arc', 5, 'fr')).toBeNull();
  });
});

describe('a rank in a container', () => {
  const rank = (type: string, n: number, of: number | null, parentType = 'volume') => ({
    type,
    typeLabel: 'Saga',
    n,
    of,
    parentType,
  });

  test('in French, with the masculine ordinal', () => {
    expect(rankLabel(rank('manga-chapter', 1, 27), 'fr')).toBe('1ᵉʳ chapitre sur 27');
    expect(rankLabel(rank('arc', 5, null), 'fr')).toBe('5ᵉ arc');
    expect(rankLabel(rank('arc', 1, null, 'saga'), 'fr')).toBe('1ᵉʳ arc de la saga');
  });

  test('in English, never read as a page number', () => {
    expect(rankLabel(rank('manga-chapter', 7, null), 'en')).toBe('7th chapter');
    expect(rankLabel(rank('anime-episode', 2, 14), 'en')).toBe('2nd episode of 14');
    expect(rankLabel(rank('arc', 13, null), 'en')).toBe('13th arc');
  });

  test('a type without a noun of its own says its number', () => {
    expect(rankLabel(rank('saga', 2, null), 'fr')).toBe('saga n° 2');
  });
});

describe('a count', () => {
  test('says what it counts, and that it stops at the position', () => {
    expect(countLabel(27, 'manga-chapter', true, 'fr')).toBe('27 chapitres');
    expect(countLabel(1, 'manga-chapter', true, 'fr')).toBe('1 chapitre');
    expect(countLabel(12, 'manga-chapter', false, 'fr')).toBe('12 chapitres jusqu’ici');
    expect(countLabel(4, 'volume', true, 'en')).toBe('4 volumes');
    expect(countLabel(9, null, false, 'fr')).toBe('9 jusqu’ici');
  });
});
