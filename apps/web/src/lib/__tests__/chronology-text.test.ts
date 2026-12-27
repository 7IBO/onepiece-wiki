import { describe, expect, test } from 'bun:test';
import { spanPieces } from '../chronology-text';

describe('spanPieces', () => {
  test('an arc over on both axes gives both spans', () => {
    expect(spanPieces('en', 'manga', { from: 1, to: 7 }, { from: 1, to: 3 }))
      .toEqual(['ch. 1 to 7', 'ep. 1 to 3']);
  });

  test('an open span on the other axis says where it started, never a single episode', () => {
    expect(spanPieces('fr', 'manga', { from: 909, to: 1057 }, { from: 890, to: null }))
      .toEqual(['ch. 909 à 1057', 'depuis l’ép. 890']);
    expect(spanPieces('fr', 'anime', { from: 1156, to: null }, { from: 1126, to: 1180 }))
      .toEqual(['depuis l’ép. 1156', 'ch. 1126 à 1180']);
  });

  test('two open spans join into one phrase', () => {
    expect(spanPieces('fr', 'manga', { from: 909, to: null }, { from: 890, to: null }))
      .toEqual(['depuis le ch. 909 et l’ép. 890']);
  });

  test('without the other axis, the followed one alone', () => {
    expect(spanPieces('fr', 'manga', { from: 909, to: null }, null)).toEqual(['depuis le ch. 909']);
    expect(spanPieces('en', 'anime', { from: 5, to: 5 }, null)).toEqual(['ep. 5']);
  });
});
