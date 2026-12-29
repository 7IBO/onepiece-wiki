/**
 * Pure unit coverage of the spoiler-cursor primitives (cookie parsing
 * + source visibility) and the region-aware availability link
 * resolution — no artifact required.
 */
import { describe, expect, test } from 'bun:test';
import { resolveAvailabilityUrl } from '../links.ts';
import {
  EMPTY_CURSOR,
  gateCursor,
  givesAwayReveal,
  isDepartureVisible,
  isLinkRevealed,
  isRevealed,
  isSourceVisible,
  mangaReachedAt,
  parseProgressCookie,
} from '../progress.ts';

describe('parseProgressCookie', () => {
  test('parses plain and URI-encoded JSON', () => {
    expect(parseProgressCookie('{"manga":1044,"anime":1071}')).toEqual({
      manga: 1044,
      anime: 1071,
    });
    expect(parseProgressCookie(encodeURIComponent('{"manga":100}'))).toEqual({
      manga: 100,
      anime: null,
    });
  });

  test('tolerates junk without throwing', () => {
    expect(parseProgressCookie(undefined)).toEqual(EMPTY_CURSOR);
    expect(parseProgressCookie('')).toEqual(EMPTY_CURSOR);
    expect(parseProgressCookie('not json')).toEqual(EMPTY_CURSOR);
    expect(parseProgressCookie('[1,2]')).toEqual({ manga: null, anime: null });
    expect(parseProgressCookie('{"manga":"x","anime":-3}')).toEqual(EMPTY_CURSOR);
  });
});

describe('isSourceVisible', () => {
  const cursor = { manga: 100, anime: 50 } as const;

  test('numeric anchors compare against their axis', () => {
    expect(isSourceVisible('manga-chapter:100', cursor)).toBe(true);
    expect(isSourceVisible('manga-chapter:101', cursor)).toBe(false);
    expect(isSourceVisible('anime-episode:50', cursor)).toBe(true);
    expect(isSourceVisible('anime-episode:51', cursor)).toBe(false);
  });

  test('missing anchors and unfilterable source types pass', () => {
    expect(isSourceVisible(null, cursor)).toBe(true);
    expect(isSourceVisible(undefined, cursor)).toBe(true);
    expect(isSourceVisible('film:red', cursor)).toBe(true);
    expect(isSourceVisible('sbs:volume-105', cursor)).toBe(true);
    // Un slug non numérique sur un axe lié reste visible : il n'y a
    // rien à comparer au curseur.
    expect(isSourceVisible('manga-chapter:special', cursor)).toBe(true);
  });

  test("un axe VIDE vaut zéro dès qu'une position est déclarée ailleurs", () => {
    // C'est la promesse du produit. Avant, un lecteur au chapitre 100
    // qui n'avait rien dit de l'anime se voyait offrir le titre de
    // l'épisode 1071 — « Luffy's Peak - Attained! Gear 5 ».
    expect(isSourceVisible('anime-episode:1071', { manga: 100, anime: null })).toBe(false);
    expect(isSourceVisible('manga-chapter:9999', { manga: null, anime: 5 })).toBe(false);
    // …et l'axe renseigné continue de filtrer normalement.
    expect(isSourceVisible('anime-episode:5', { manga: null, anime: 5 })).toBe(true);
  });

  test('sans AUCUNE position déclarée, le wiki ne filtre rien', () => {
    // Un premier visiteur n'a pas demandé à être protégé, et un site
    // vide serait le mauvais accueil.
    expect(isSourceVisible('manga-chapter:9999', EMPTY_CURSOR)).toBe(true);
    expect(isSourceVisible('anime-episode:1176', EMPTY_CURSOR)).toBe(true);
  });
});

describe('isDepartureVisible (former-member spoiler rule)', () => {
  // Membership ended at Ch. 500 — e.g. a member who left the crew.
  const departure = 'manga-chapter:500';

  test('cursor BEFORE the departure: renders as current (no spoiler)', () => {
    expect(isDepartureVisible(departure, { manga: 400, anime: null })).toBe(false);
    expect(isDepartureVisible(departure, { manga: 499, anime: null })).toBe(false);
  });

  test('cursor AT or AFTER the departure: the end is known', () => {
    expect(isDepartureVisible(departure, { manga: 500, anime: null })).toBe(true);
    expect(isDepartureVisible(departure, { manga: 600, anime: null })).toBe(true);
  });

  test('no cursor (wiki default): departures are visible', () => {
    expect(isDepartureVisible(departure, EMPTY_CURSOR)).toBe(true);
  });

  test('never-ended relations have no visible departure', () => {
    expect(isDepartureVisible(null, EMPTY_CURSOR)).toBe(false);
    expect(isDepartureVisible(null, { manga: 9999, anime: null })).toBe(false);
  });

  test('non-axis departure anchors (film, sbs) stay visible (v1 rule)', () => {
    expect(isDepartureVisible('film:red', { manga: 1, anime: null })).toBe(true);
  });
});

describe('resolveAvailabilityUrl', () => {
  const templates = [
    { template: 'https://www.amazon.com/dp/{id}', region: null },
    { template: 'https://www.amazon.fr/dp/{id}', region: 'FR' },
  ];

  test('fr locale prefers the FR-region template', () => {
    expect(
      resolveAvailabilityUrl({
        locale: 'fr',
        urlOverride: null,
        externalId: '2723488527',
        templates,
        homepage: 'https://www.amazon.fr',
      }),
    ).toBe('https://www.amazon.fr/dp/2723488527');
  });

  test('en locale falls back to the region-less default', () => {
    expect(
      resolveAvailabilityUrl({
        locale: 'en',
        urlOverride: null,
        externalId: '2723488527',
        templates,
        homepage: null,
      }),
    ).toBe('https://www.amazon.com/dp/2723488527');
  });

  test('fr locale without an FR template uses the default', () => {
    expect(
      resolveAvailabilityUrl({
        locale: 'fr',
        urlOverride: null,
        externalId: '42',
        templates: [{ template: 'https://x.example/{id}', region: null }],
        homepage: null,
      }),
    ).toBe('https://x.example/42');
  });

  test('explicit url qualifier overrides everything', () => {
    expect(
      resolveAvailabilityUrl({
        locale: 'fr',
        urlOverride: 'https://direct.example/watch',
        externalId: '42',
        templates,
        homepage: 'https://home.example',
      }),
    ).toBe('https://direct.example/watch');
  });

  test('no external id degrades to the homepage, then to null', () => {
    expect(
      resolveAvailabilityUrl({
        locale: 'en',
        urlOverride: null,
        externalId: null,
        templates,
        homepage: 'https://home.example',
      }),
    ).toBe('https://home.example');
    expect(
      resolveAvailabilityUrl({
        locale: 'en',
        urlOverride: null,
        externalId: null,
        templates: [],
        homepage: null,
      }),
    ).toBeNull();
  });
});

describe('an episode reaches the chapters it adapts', () => {
  const rows = [
    { episode: 1, chapter: 1 },
    { episode: 1, chapter: 2 },
    { episode: 4, chapter: 1 },
    { episode: 4, chapter: 3 },
    { episode: 4, chapter: 4 },
    { episode: 5, chapter: 5 },
    { episode: 5, chapter: 6 },
    { episode: 5, chapter: 7 },
    { episode: 504, chapter: 1 },
  ];

  test('the furthest middle chapter up to the episode', () => {
    expect(mangaReachedAt(1, rows)).toBe(1);
    expect(mangaReachedAt(4, rows)).toBe(3);
    expect(mangaReachedAt(5, rows)).toBe(6);
    expect(mangaReachedAt(1000, rows)).toBe(6);
  });

  test('one stray link does not carry the reader ahead', () => {
    expect(mangaReachedAt(1, [{ episode: 1, chapter: 2 }, { episode: 1, chapter: 598 }])).toBe(2);
    const three = [{ episode: 1, chapter: 2 }, { episode: 1, chapter: 3 }, {
      episode: 1,
      chapter: 598,
    }];
    expect(mangaReachedAt(1, three)).toBe(3);
  });

  test('null before the first adapting episode', () => {
    expect(mangaReachedAt(0, rows)).toBeNull();
    expect(mangaReachedAt(3, [{ episode: 4, chapter: 1 }])).toBeNull();
  });

  test('an anime-only reader is gated by the chapters seen', () => {
    expect(gateCursor({ manga: null, anime: 5 }, rows)).toEqual({ manga: 6, anime: 5 });
  });

  test('a manga reader, a reader on both axes and no reader are left alone', () => {
    expect(gateCursor({ manga: 40, anime: null }, rows)).toEqual({ manga: 40, anime: null });
    expect(gateCursor({ manga: 40, anime: 5 }, rows)).toEqual({ manga: 40, anime: 5 });
    expect(gateCursor(EMPTY_CURSOR, rows)).toBe(EMPTY_CURSOR);
  });
});

describe('givesAwayReveal', () => {
  test('a status that says the value is false, or a truth beside it', () => {
    for (const status of ['believed_by_world', 'believed_by_characters', 'retconned']) {
      expect(givesAwayReveal(status, null)).toBe(true);
    }
    expect(givesAwayReveal('rumored', { value: 'a', actual_value: 'b' })).toBe(true);
    expect(givesAwayReveal('rumored', { value_key: 'a', actual_value_key: 'b' })).toBe(true);
  });

  test('a status the story itself gives at that moment stays', () => {
    for (const status of ['true', 'confirmed', 'revealed_to_reader', 'rumored', 'implied']) {
      expect(givesAwayReveal(status, { value: 'a' })).toBe(false);
    }
  });
});

describe('isRevealed', () => {
  const entry = (entry_index: number, value: Record<string, unknown>, status = 'true') => ({
    entry_index,
    value,
    epistemic_status: status,
  });
  const believed = entry(1, { value: 'dead', actual_value: 'alive' }, 'believed_by_world');

  test('a later entry reveals only when it holds the truth or settles it', () => {
    expect(isRevealed(believed, [entry(0, { value: 'alive' }), believed])).toBe(false);
    expect(isRevealed(believed, [believed, entry(2, { value: 'missing' })])).toBe(false);
    expect(isRevealed(believed, [believed, entry(2, { value: 'alive' })])).toBe(true);
    expect(isRevealed(believed, [believed, entry(2, { value: 'hidden' }, 'confirmed')])).toBe(true);
  });

  test('a truth that is a list is compared by content', () => {
    const list = entry(0, { value: ['a'], actual_value: ['b'] }, 'believed_by_world');
    expect(isRevealed(list, [list, entry(1, { value: ['b'] })])).toBe(true);
  });

  test('a retconned value is revealed by its replacement, listed before or after', () => {
    const retconned = entry(1, { value: 'foosha', superseded_by: 'goa' }, 'retconned');
    expect(isRevealed(retconned, [retconned])).toBe(false);
    expect(isRevealed(retconned, [entry(0, { value: 'goa' }), retconned])).toBe(true);
  });
});

describe('isLinkRevealed', () => {
  test('its reveal comes before its end, which stands in when there is none', () => {
    const at = (manga: number) => ({ manga, anime: null });
    const secret = { revealed_since: 'manga-chapter:593' };
    expect(isLinkRevealed(secret, 'manga-chapter:100', at(592))).toBe(false);
    expect(isLinkRevealed(secret, null, at(593))).toBe(true);
    expect(isLinkRevealed(null, 'manga-chapter:100', at(100))).toBe(true);
    expect(isLinkRevealed(null, null, at(9999))).toBe(false);
  });
});
