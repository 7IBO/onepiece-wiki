import { describe, expect, test } from 'bun:test';
import type { AppearanceGroupView, EntityChip, SequenceView } from '../../../server/views';
import { firstElsewhere, readHere, readNext } from '../read-mark';

const nowhere = { manga: null, anime: null };

function sequence(number: number, beyond: number | null): SequenceView {
  return {
    propertyId: 'number',
    label: 'Number',
    number,
    total: number,
    prev: null,
    next: null,
    beyond: beyond === null
      ? null
      : { urlSegment: 'chapters', slug: String(beyond), number: beyond },
  };
}

function chip(type: string, n: number): EntityChip {
  const urlSegment = type === 'manga-chapter' ? 'chapters' : 'episodes';
  return {
    id: `${type}:${n}`,
    type,
    urlSegment,
    typeLabel: type,
    slug: String(n),
    name: String(n),
  };
}

function group(type: string, numbers: readonly number[]): AppearanceGroupView {
  return {
    key: `features.inverse:${type}`,
    label: 'Features',
    type,
    typeLabel: type,
    count: numbers.length,
    total: 2000,
    items: numbers.map((n) => ({
      chip: chip(type, n),
      number: n,
      current: false,
      image: null,
      context: null,
    })),
  };
}

describe('« J’ai lu ce chapitre »', () => {
  test('offered on a chapter or an episode the reader has not reached', () => {
    expect(readHere('manga-chapter', 69, nowhere)).toEqual({ axis: 'manga', n: 69 });
    expect(readHere('manga-chapter', 1044, { manga: 1043, anime: null })).toEqual({
      axis: 'manga',
      n: 1044,
    });
    expect(readHere('anime-episode', 31, { manga: 1043, anime: null })).toEqual({
      axis: 'anime',
      n: 31,
    });
  });

  test('never once the reader is there, nor on another type', () => {
    expect(readHere('manga-chapter', 69, { manga: 69, anime: null })).toBeNull();
    expect(readHere('manga-chapter', 69, { manga: 1043, anime: null })).toBeNull();
    expect(readHere('character', 1, nowhere)).toBeNull();
    expect(readHere('manga-chapter', null, nowhere)).toBeNull();
  });
});

describe('« J’ai lu le chapitre suivant »', () => {
  test('on the chapter the reader is at, toward the hidden next one', () => {
    expect(readNext('manga-chapter', sequence(1043, 1044), { manga: 1043, anime: 1070 })).toEqual({
      axis: 'manga',
      n: 1044,
      href: '/chapters/1044',
    });
  });

  test('not behind the reader, not when the next one shows, not from the gated axis', () => {
    expect(readNext('manga-chapter', sequence(1000, 1001), { manga: 1043, anime: null }))
      .toBeNull();
    expect(readNext('manga-chapter', sequence(1043, null), { manga: 1043, anime: null }))
      .toBeNull();
    // An anime watcher reaches chapters through the episodes, but has said no chapter.
    expect(readNext('manga-chapter', sequence(1040, 1041), { manga: null, anime: 1070 }))
      .toBeNull();
    expect(readNext('arc', sequence(30, 31), { manga: 1043, anime: null })).toBeNull();
  });
});

describe('first appearance on the other axis', () => {
  test('the earliest episode a page appears in, next to its first chapter', () => {
    const appearances = [group('manga-chapter', [551, 552]), group('anime-episode', [472, 460])];
    expect(firstElsewhere('character', 'manga-chapter', appearances)?.id).toBe('anime-episode:460');
    expect(firstElsewhere('character', 'anime-episode', appearances)?.id).toBe('manga-chapter:551');
  });

  test('nothing when the base holds no link, and never on a chapter or an episode', () => {
    expect(firstElsewhere('character', 'manga-chapter', [group('manga-chapter', [1])])).toBeNull();
    const appearances = [group('anime-episode', [4])];
    expect(firstElsewhere('manga-chapter', 'manga-chapter', appearances)).toBeNull();
    expect(firstElsewhere('character', 'sbs', appearances)).toBeNull();
  });
});
