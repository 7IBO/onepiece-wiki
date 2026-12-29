import type { DecidableEntity } from '@onepiece-wiki/schemas';
import { describe, expect, it } from 'bun:test';
import { ageOf, classify, type ClassifyContext, type Units } from '../src/sync/classify.ts';
import { compareFacts, type FactChange, type FactGroups, factsOf } from '../src/sync/facts.ts';
import type { SyncRules } from '../src/sync/rules.ts';

type Bounty = { value: number; since?: string; };
const at = (value: number, chapter?: number): Bounty => ({
  value,
  ...(chapter === undefined ? {} : { since: `manga-chapter:${chapter}` }),
});

function character(
  properties: Record<string, unknown>,
  relations: DecidableEntity['relations'] = [],
): FactGroups {
  return factsOf({ properties, relations } as DecidableEntity, () => ({}));
}
const bounties = (...list: Bounty[]): FactGroups => character({ bounty: list });
const named = (en: string, ja?: string): FactGroups =>
  factsOf(
    { properties: { name: { value_key: 'character.x.name' } } } as DecidableEntity,
    () => ({ en, ...(ja === undefined ? {} : { ja }) }),
  );
const hows = (changes: readonly FactChange[]): string[] => changes.map((c) => c.how);

describe('compareFacts: only what the page itself changed', () => {
  it('says nothing of a value a human corrected here', () => {
    const page = character({ height: { value: 180 } });
    expect(compareFacts(page, page, character({ height: { value: 174 } }))).toEqual([]);
  });

  it('says nothing of a change we already hold', () => {
    const live = bounties(at(30, 96), at(100, 217));
    expect(compareFacts(bounties(at(30, 96)), live, live)).toEqual([]);
  });

  it('tells a value added, changed, withdrawn and disputed', () => {
    const [a, b, c] = [174, 180, 190].map((value) => character({ height: { value } }));
    const none = character({});
    expect(hows(compareFacts(none, a!, none))).toEqual(['added']);
    expect(hows(compareFacts(a!, b!, a!))).toEqual(['changed']);
    expect(hows(compareFacts(a!, none, a!))).toEqual(['withdrawn']);
    expect(hows(compareFacts(a!, b!, c!))).toEqual(['disputed']);
  });

  it('names, on a new value, the one the page stopped showing', () => {
    const [change, ...rest] = compareFacts(
      bounties(at(30, 96)),
      bounties(at(100, 217)),
      bounties(at(30, 96)),
    );
    expect(rest).toEqual([]);
    expect(change?.how).toBe('added');
    expect(change?.left?.map((f) => f.value)).toEqual([30]);
  });

  it('reports a value gone from a box that lists them all', () => {
    const base = bounties(at(30, 96), at(50, 40));
    const changes = compareFacts(base, bounties(at(30, 96), at(90, 60)), base);
    expect(hows(changes)).toEqual(['added', 'withdrawn']);
  });

  it('disputes what replaces a value a human changed or removed', () => {
    const base = bounties(at(30, 96), at(100, 217));
    const raised = bounties(at(30, 96), at(120, 217));
    expect(hows(compareFacts(base, raised, bounties(at(30, 96), at(90, 213))))).toEqual([
      'disputed',
    ]);
    const redated = bounties(at(30, 96), at(100, 218));
    expect(hows(compareFacts(base, redated, bounties(at(30, 96))))).toEqual(['disputed']);
    const moved = bounties(at(30, 96), at(120, 218));
    expect(hows(compareFacts(base, moved, bounties(at(30, 96))))).toEqual(['disputed']);
    // A list of one, as the mappers write a height: it names our value.
    const height = (value: number): FactGroups => character({ height: [{ value }] });
    const [change] = compareFacts(height(180), height(190), height(174));
    expect(change).toMatchObject({ how: 'disputed', before: { value: 174 } });
  });

  it('reads a moved date as a change of the same value', () => {
    const [change] = compareFacts(
      bounties(at(30, 96)),
      bounties(at(30, 95)),
      bounties(at(30, 96)),
    );
    expect(change?.how).toBe('changed');
    expect(change?.before?.anchors).toEqual(['manga-chapter:96']);
  });

  it('names the language when only its text moved', () => {
    const [change, ...rest] = compareFacts(
      named('Nami', 'なみ'),
      named('Nami', 'ナミ'),
      named('Nami', 'なみ'),
    );
    expect(rest).toEqual([]);
    expect(change).toMatchObject({ how: 'changed', locale: 'ja' });
  });

  it('sees it under a name whose English text we corrected', () => {
    const changes = compareFacts(
      named('Nami', 'なみ'),
      named('Nami', 'ナミ'),
      named('Nami the Cat Burglar', 'なみ'),
    );
    expect(changes).toMatchObject([{ how: 'changed', locale: 'ja' }]);
  });

  it('sees a link that came and one that left', () => {
    const link = (target: string): FactGroups =>
      character({}, [{ type: 'member-of', target }] as unknown as DecidableEntity['relations']);
    const changes = compareFacts(link('crew:a'), link('crew:b'), link('crew:a'));
    expect(hows(changes).sort()).toEqual(['added', 'withdrawn']);
  });
});

const units: Units = {
  releasedAt: (id) =>
    ({
      'manga-chapter:1170': '2026-01-05',
      'manga-chapter:1201': '2026-12-20',
      'manga-chapter:1203': '2027-01-04',
      'manga-chapter:217': '2001-11-19',
      'manga-chapter:96': '1999-07-19',
      'manga-chapter:50': '1998-08-10',
      'anime-episode:1100': null,
      'anime-episode:1179': null,
      'card:3': null,
    } as Record<string, string | null>)[id],
  latest: (type) => ({ 'manga-chapter': 1203, 'anime-episode': 1180 })[type] ?? null,
};
const rules: SyncRules = {
  recent_days: 14,
  numbered: [],
  applied: [{ rule: 'higher-cited-value', entity_type: 'character', property: 'bounty' }],
};
const ctx: ClassifyContext = { rules, units, today: '2026-12-29' };

describe('ageOf', () => {
  it('uses the date, then the rank of a unit with none', () => {
    expect(ageOf('manga-chapter:1203', ctx)).toBe('unreleased');
    expect(ageOf('manga-chapter:1201', ctx)).toBe('recent');
    expect(ageOf('manga-chapter:1170', ctx)).toBe('published');
    expect(ageOf('anime-episode:1181', ctx)).toBe('unreleased');
    expect(ageOf('anime-episode:1179', ctx)).toBe('recent');
    expect(ageOf('anime-episode:1100', ctx)).toBe('published');
  });

  it('never calls published what it cannot place', () => {
    expect(ageOf('card:3', ctx)).toBe('unknown');
    expect(ageOf('sbs:volume-4', ctx)).toBe('unknown');
    // A number below the latest that the corpus does not hold.
    expect(ageOf('manga-chapter:900', ctx)).toBe('unknown');
  });
});

describe('classify', () => {
  const held = bounties(at(30, 96));
  const verdict = (live: FactGroups, stored = held, base = stored, type = 'character') =>
    compareFacts(base, live, stored).map((change) => classify(type, change, stored, ctx));

  it('applies alone a higher bounty cited later, at a published unit', () => {
    expect(verdict(bounties(at(30, 96), at(100, 217)))).toEqual([
      { level: 'applied', kind: 'new_value', rule: 'higher-cited-value' },
    ]);
  });

  it('proposes the same one when it is lower, undated or of another type', () => {
    const proposed = [{ level: 'proposed', kind: 'new_value' }] as const;
    expect(verdict(bounties(at(30, 96), at(20, 217)))).toEqual([...proposed]);
    expect(verdict(bounties(at(30, 96), at(100)))).toEqual([...proposed]);
    expect(verdict(bounties(at(30, 96), at(100, 217)), held, held, 'crew')).toEqual([...proposed]);
    // Nothing dates the character: no first appearance to compare with.
    expect(verdict(bounties(at(100, 217)), character({}))).toEqual([...proposed]);
  });

  it('proposes it when another value left the page in the same edit', () => {
    const both = bounties(at(30, 96), at(100, 217));
    const split = bounties(at(30, 96), at(90, 217), at(120, 218));
    expect(verdict(split, both).map((v) => v.level)).toEqual(['proposed', 'proposed']);
    expect(verdict(bounties(at(30, 96), at(120, 218)), both).map((v) => v.level))
      .not.toContain('applied');
  });

  it('never applies a value dated before the first appearance', () => {
    expect(verdict(bounties(at(30, 96), at(100, 50)))).toEqual([
      { level: 'proposed', kind: 'before_first_appearance' },
    ]);
  });

  it('flags recent and unreleased units before anything else', () => {
    expect(verdict(bounties(at(30, 96), at(100, 1201)))[0]?.kind).toBe('recent_spoiler');
    expect(verdict(bounties(at(30, 96), at(100, 1203)))[0]).toEqual({
      level: 'flagged',
      kind: 'unreleased',
    });
  });

  it('flags a contradiction and proposes a correction', () => {
    const height = (value: number): FactGroups => character({ height: { value } });
    expect(verdict(height(180), height(190), height(174))[0]?.kind).toBe('contradiction');
    expect(verdict(height(180), height(174))[0]).toEqual({ level: 'proposed', kind: 'correction' });
    expect(verdict(character({}), height(174))[0]?.level).toBe('proposed');
  });
});
