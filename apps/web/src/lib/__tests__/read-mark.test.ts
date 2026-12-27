import { describe, expect, test } from 'bun:test';
import type { SequenceView } from '../../../server/views';
import { movedTo, readHere, readNext } from '../read-mark';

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

  test('never a chapter to an anime watcher: the episode says which chapters they saw', () => {
    expect(readHere('manga-chapter', 1044, { manga: null, anime: 1070 })).toBeNull();
    expect(readHere('anime-episode', 1071, { manga: null, anime: 1070 })).toEqual({
      axis: 'anime',
      n: 1071,
    });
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

describe('the position a click writes', () => {
  test('the cookie as it is now, moved to the mark, never back', () => {
    expect(movedTo({ manga: 500, anime: 400 }, { axis: 'manga', n: 501 })).toEqual({
      manga: 501,
      anime: 400,
    });
    expect(movedTo({ manga: 500, anime: 400 }, { axis: 'manga', n: 69 })).toBeNull();
    expect(movedTo(nowhere, { axis: 'anime', n: 12 })).toEqual({ manga: null, anime: 12 });
  });

  test('no chapter for an anime watcher, even from a page drawn before they said so', () => {
    expect(movedTo({ manga: null, anime: 1070 }, { axis: 'manga', n: 69 })).toBeNull();
  });
});
