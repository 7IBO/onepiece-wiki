import { describe, expect, it } from 'bun:test';
import { type DatedCharacter, mapDatedCharacter } from '../src/fandom/dated-character.ts';
import { buildTitleIndex } from '../src/fandom/registry.ts';

const link = (
  entityId: string,
  page: string,
): Parameters<typeof buildTitleIndex>[0]['pages'][0] => ({
  entityId,
  page,
  pageId: 1,
  redirects: [],
});
const ctx = {
  titleIndex: buildTitleIndex({
    pages: [
      link('crew:red-crew', 'Red Crew'),
      link('crew:old-crew', 'Old Crew'),
      link('organization:hidden', 'Hidden'),
      link('devil-fruit:kiri-kiri-no-mi', 'Kiri Kiri no Mi'),
    ],
  }),
  occupations: new Map([['doctor', 'doctor'], ['spy', 'spy']]),
};
const dates: Record<string, string> = {
  'crew:red-crew': 'manga-chapter:5',
  'devil-fruit:kiri-kiri-no-mi': 'manga-chapter:60',
};
const cite = (chapter: number): string => `{{Qref|chap=${chapter}|Something happens.}}`;

const DORA: DatedCharacter = {
  page: 'Dora D. Mask',
  names: [
    { text: 'Dora', since: 'manga-chapter:50', why: 'She gives her name.' },
    { text: 'The Mask', since: 'manga-chapter:50', why: 'What she was called.', alias: true },
    { text: 'Dora D. Mask', since: 'manga-chapter:90', why: 'Her whole name is told.' },
  ],
};

type Mapped = {
  readonly id: string;
  readonly properties: Record<string, readonly Record<string, unknown>[]>;
  readonly relations: readonly unknown[];
};
function read(box: string, dated: DatedCharacter = DORA): Mapped & { readonly en: unknown; } {
  const wikitext = `{{Char Box\n| ename = Dora D. Mask\n| jname = ドラ\n| first = ${
    cite(10)
  }\n${box}\n}}`;
  const out = mapDatedCharacter(
    { title: dated.page, pageId: 1, wikitext },
    dated,
    ctx,
    (id) => dates[id] ?? null,
  );
  if (out === null) throw new Error('no infobox');
  return { ...(out.entity as unknown as Mapped), en: out.translations.en };
}

describe('mapDatedCharacter', () => {
  it('opens at the first name and takes its address from it', () => {
    const { id, properties, en } = read('');
    expect(id).toBe('character:dora');
    expect(properties['name']).toEqual([
      { value_key: 'character.dora.name.dora', name_type: 'alias', since: 'manga-chapter:50' },
      { value_key: 'character.dora.name.the-mask', name_type: 'alias', since: 'manga-chapter:50' },
      { value_key: 'character.dora.name.common', name_type: 'common', since: 'manga-chapter:90' },
    ]);
    expect(en).toEqual({
      'character.dora.name.dora': 'Dora',
      'character.dora.name.the-mask': 'The Mask',
      'character.dora.name.common': 'Dora D. Mask',
    });
  });

  it('dates nothing before the opening', () => {
    const { properties } = read(`| bounty = 200${cite(70)}<br />100${cite(12)}`);
    expect(properties['status']).toEqual([{ value: 'alive', since: 'manga-chapter:50' }]);
    expect(properties['bounty']).toEqual([
      { value: 100, since: 'manga-chapter:50' },
      { value: 200, since: 'manga-chapter:70' },
    ]);
  });

  it('leaves a death or a doubt without a chapter undated', () => {
    expect(read('| status = 2').properties['status']).toEqual([{ value: 'dead' }]);
    expect(read('| status = 1').properties['status']).toEqual([{ value: 'unknown' }]);
    expect(read(`| status = 2${cite(80)}`).properties['status']).toEqual([
      { value: 'dead', since: 'manga-chapter:80' },
    ]);
  });

  it('leaves out what only the novels or the films say', () => {
    const { properties } = read(`| bounty = 200${cite(70)}<br />90{{Status|noncanon}}${cite(12)}`);
    expect(properties['bounty']).toEqual([{ value: 200, since: 'manga-chapter:70' }]);
  });

  it('keeps an epithet only when its own reference follows', () => {
    const mist = '{{Nihongo|"Lady of the Mist"|霧|Kiri}}';
    expect(read(`| epithet = ${mist}${cite(66)}`).properties['epithet']).toEqual([
      { value_key: 'character.dora.epithet.lady-of-the-mist', since: 'manga-chapter:66' },
    ]);
    const other = `| epithet = ${mist}; {{Nihongo|"Fog"|霧|Kiri}}${cite(12)}`;
    expect(read(other).properties['epithet']).toBeUndefined();
    expect(read(`| epithet = {{Nihongo|"Dora"|ドラ|Dora}}${cite(66)}`).properties['epithet'])
      .toBeUndefined();
  });

  it('dates the occupations by the last one told, or leaves them out', () => {
    const both = read(`| occupation = [[Doctor]];${cite(55)}<br />[[Spy]]${cite(88)}`);
    expect(both.properties['occupation']).toEqual([
      { value: ['doctor', 'spy'], since: 'manga-chapter:88' },
    ]);
    expect(read(`| occupation = [[Doctor]];${cite(55)}<br />[[Spy]]`).properties['occupation'])
      .toBeUndefined();
  });

  it('keeps a plain membership and leaves the ended or hidden ones', () => {
    const line = `[[Red Crew]];${cite(12)} [[Old Crew]] (disbanded)${cite(12)}`;
    expect(read(`| affiliation = ${line}<br />[[Hidden]]${cite(80)}`).relations).toEqual([
      { type: 'member-of', target: 'crew:red-crew', qualifiers: { since: 'manga-chapter:50' } },
    ]);
  });

  it('dates a fruit by its first use, unless a human refuses it', () => {
    const box = '| dfname = [[Kiri Kiri no Mi]]';
    expect(read(box).relations).toEqual([{
      type: 'ate-fruit',
      target: 'devil-fruit:kiri-kiri-no-mi',
      qualifiers: { since: 'manga-chapter:60' },
    }]);
    expect(read(box, { ...DORA, without: ['ate-fruit'] }).relations).toEqual([]);
  });
});
