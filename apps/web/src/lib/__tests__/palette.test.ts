/**
 * The palette's grouping: ranking kept, and a count of only what the
 * server sent (the gate ran there; counting more would be a spoiler).
 */
import { describe, expect, it } from 'bun:test';
import type { SearchResultView } from '../../../server/search';
import { groupHits, PALETTE_LIMIT, type PaletteHit, toPaletteAnswer } from '../palette';

function hit(id: string, type: string, typeLabel: string): PaletteHit {
  return { id, href: `/${type}s/${id}`, name: id, type, typeLabel, secondary: null, matched: null };
}

const ranked: readonly PaletteHit[] = [
  hit('gomu-gomu', 'devil-fruit', 'Fruits du démon'),
  hit('luffy', 'character', 'Personnages'),
  hit('nika', 'character', 'Personnages'),
  hit('hito-hito', 'devil-fruit', 'Fruits du démon'),
  hit('1044', 'manga-chapter', 'Chapitres'),
];

describe('groupHits', () => {
  it('orders groups by where their best hit ranked', () => {
    expect(groupHits(ranked).map((g) => g.label)).toEqual([
      'Fruits du démon',
      'Personnages',
      'Chapitres',
    ]);
  });

  it('keeps every hit and the order inside a group', () => {
    expect(groupHits(ranked).flatMap((g) => g.hits.map((h) => h.id))).toEqual([
      'gomu-gomu',
      'hito-hito',
      'luffy',
      'nika',
      '1044',
    ]);
  });

  it('counts only what it was given', () => {
    const gated = ranked.filter((h) => h.id === 'gomu-gomu' || h.id === 'luffy');
    expect(groupHits(gated).map((g) => [g.label, g.hits.length])).toEqual([
      ['Fruits du démon', 1],
      ['Personnages', 1],
    ]);
  });

  it('is empty for no hits', () => {
    expect(groupHits([])).toEqual([]);
  });
});

function result(n: number): SearchResultView {
  return {
    id: `character:c${n}`,
    type: 'character',
    urlSegment: 'characters',
    typeLabel: 'Personnages',
    slug: `c${n}`,
    name: `C${n}`,
    matched: null,
    matchedLabel: null,
    secondary: null,
    tag: null,
    image: null,
  };
}

describe('toPaletteAnswer', () => {
  it('caps the rows and builds each address from the type segment and slug', () => {
    const answer = toPaletteAnswer({
      query: 'c',
      results: Array.from({ length: 20 }, (_, n) => result(n)),
      approximate: false,
      truncated: false,
    });
    expect(answer.hits).toHaveLength(PALETTE_LIMIT);
    expect(answer.hits[0]?.href).toBe('/characters/c0');
  });
});
