import { describe, expect, it } from 'bun:test';
import type { EntityListItem } from '../../../server/views';
import { applyListQuery, listHref, readListQuery, sortItems, sortsOf } from '../list-query';

function item(
  slug: string,
  presence: number,
  arrival: number | null,
  ordinal: number | null = null,
): EntityListItem {
  return {
    slug,
    name: slug,
    english: slug,
    ordinal,
    facets: {},
    image: null,
    faces: [],
    secondary: null,
    subtitle: null,
    tag: null,
    native: null,
    presence,
    arrival,
  };
}

/** People seen once and never counted. */
const crowd = (size: number): readonly EntityListItem[] =>
  Array.from({ length: size }, (_, i) => item(`someone-${i}`, 0, 1));

const slugs = (items: readonly EntityListItem[]): readonly string[] => items.map((i) => i.slug);

describe('the order of a list', () => {
  const people = [item('ace', 3, 154), item('koby', 9, 2), item('luffy', 90, 1), item('tom', 3, 2)];

  it('puts the most present first, the earliest first when equal', () => {
    expect(slugs(sortItems(people, 'presence'))).toEqual(['luffy', 'koby', 'tom', 'ace']);
  });

  it('follows the story, by name when two arrive together', () => {
    expect(slugs(sortItems(people, 'arrival'))).toEqual(['luffy', 'koby', 'tom', 'ace']);
  });

  it('closes the arrivals with what nothing dates', () => {
    expect(slugs(sortItems([item('a', 0, null), item('b', 0, 5)], 'arrival'))).toEqual(['b', 'a']);
  });

  it('offers presence only when it was counted, so only to a reader with a position', () => {
    const cast = [...people, ...crowd(12)];
    expect(sortsOf(cast)).toEqual(['presence', 'arrival', 'name']);
    expect(sortsOf(cast.map((i) => ({ ...i, presence: 0 })))).toEqual(['arrival', 'name']);
  });

  it('does not rank a type where few appearances were counted', () => {
    const crews = [
      item('buggy', 9, 9),
      ...['straw-hats', 'arlong', 'krieg', 'kuro'].map((slug, i) => item(slug, 0, i)),
    ];
    expect(sortsOf(crews)).toEqual(['arrival', 'name']);
  });

  it('ranks a cast of which a quarter was counted: the known faces come first', () => {
    expect(sortsOf([...people, ...crowd(12)])[0]).toBe('presence');
    expect(sortsOf([...people, ...crowd(13)])[0]).toBe('arrival');
  });

  it('does not rank a short list, where one count weighs too much', () => {
    expect(sortsOf(people)).toEqual(['arrival', 'name']);
  });

  it('leaves numbered works, and types nothing dates, in their own order', () => {
    expect(sortsOf([item('1', 0, 1, 1), item('2', 0, 2, 2)])).toEqual([]);
    expect(sortsOf([item('a', 0, null), item('b', 0, null)])).toEqual([]);
  });

  it('keeps the order in the address, and goes back to the first page', () => {
    const query = readListQuery({ sort: 'name', page: '3' }, []);
    expect(query.sort).toBe('name');
    expect(listHref('/characters', query, { sort: 'arrival' })).toBe('/characters?sort=arrival');
    expect(listHref('/characters', query, { page: 2 })).toBe('/characters?sort=name&page=2');
    expect(readListQuery({ sort: 'bounty' }, []).sort).toBeNull();
  });
});

describe('the name filter', () => {
  const places = [
    { ...item('wano-country', 0, 909), name: 'Pays des Wa', english: 'Wano Country' },
    { ...item('arabasta-kingdom', 0, 155), name: "Royaume d'Alabasta", english: 'Arabasta' },
  ];
  const found = (q: string): readonly string[] =>
    slugs(applyListQuery(places, readListQuery({ q }, [])));

  it('finds a page by the name shown and by its English name', () => {
    expect(found('pays')).toEqual(['wano-country']);
    expect(found('wano')).toEqual(['wano-country']);
  });

  it('takes a curly apostrophe for a straight one', () => {
    expect(found('d’alabasta')).toEqual(['arabasta-kingdom']);
  });
});
