/**
 * The review files of ADR-140: their formats, the queue's two rules and
 * how a decision is applied to what a machine writes.
 */
import { describe, expect, it } from 'bun:test';
import {
  applyDecisions,
  type Decision,
  DecisionFile,
  ExternalSourcesFile,
  itemIsSettled,
  QueueFile,
  type QueueItem,
  rankQueue,
  sourceOfUrl,
  upsertQueueItem,
} from '../src/index.ts';

const sources = ExternalSourcesFile.parse({
  sources: [
    {
      id: 'fandom-en',
      name: 'Fandom EN',
      url_prefixes: ['https://onepiece.fandom.com/wiki/'],
      licence: 'CC BY-SA 3.0',
      use: 'provenance',
    },
    {
      id: 'fandom-fr',
      name: 'Fandom FR',
      url_prefixes: ['https://onepiece.fandom.com/fr/wiki/'],
      licence: 'CC BY-SA 3.0',
      use: 'provenance',
    },
    {
      id: 'onepieceapi',
      name: 'onepieceapi.com',
      url_prefixes: ['https://www.onepieceapi.com/'],
      licence: 'none',
      use: 'comparison',
      derived_from: 'fandom-en',
    },
  ],
}).sources;

const item = (over: Partial<QueueItem> = {}): QueueItem =>
  QueueFile.parse({
    entity: 'character:nami',
    items: [{
      subject: { property: 'bounty' },
      level: 'proposed',
      kind: 'new_value',
      proposed: 66000000,
      since: 'manga-chapter:1053',
      evidence: [],
      created_at: '2026-12-26T06:20:00Z',
      ...over,
    }],
  }).items[0] as QueueItem;

describe('external sources', () => {
  it('tells a French Fandom page from an English one by the longest prefix', () => {
    expect(sourceOfUrl('https://onepiece.fandom.com/fr/wiki/Nami', sources)?.id).toBe('fandom-fr');
    expect(sourceOfUrl('https://onepiece.fandom.com/wiki/Nami?oldid=1', sources)?.id).toBe(
      'fandom-en',
    );
    expect(sourceOfUrl('https://www.themoviedb.org/tv/37854', sources)).toBeUndefined();
  });

  it('refuses a prefix listed twice and an unknown derived_from', () => {
    const twice = ExternalSourcesFile.safeParse({
      sources: [
        { id: 'a', name: 'A', url_prefixes: ['https://a.org/'], licence: 'x', use: 'provenance' },
        {
          id: 'b',
          name: 'B',
          url_prefixes: ['https://a.org/'],
          licence: 'x',
          use: 'comparison',
          derived_from: 'c',
        },
      ],
    });
    expect(twice.success).toBe(false);
    expect(twice.error?.issues.map((i) => i.path.at(-1))).toEqual(['url_prefixes', 'derived_from']);
  });
});

describe('file formats', () => {
  it('refuses two queue items about the same subject', () => {
    const one = item();
    const parsed = QueueFile.safeParse({
      entity: 'character:nami',
      items: [one, { ...one, proposed: 1 }],
    });
    expect(parsed.success).toBe(false);
  });

  it('keeps a quote short', () => {
    const parsed = QueueFile.safeParse({
      entity: 'character:nami',
      items: [{
        ...item(),
        evidence: [{
          source: 'fandom-en',
          url: 'https://onepiece.fandom.com/wiki/Nami',
          quote: 'x'.repeat(201),
          read_at: '2026-12-26T06:17:00Z',
        }],
      }],
    });
    expect(parsed.success).toBe(false);
  });

  it('accepts the three verdicts and refuses a decision without a reason', () => {
    const base = { decided_on: '2026-12-26', reason: 'checked in the chapter' };
    expect(
      DecisionFile.safeParse({
        entity: 'character:nami',
        decisions: [
          {
            verdict: 'keep',
            property: 'bounty',
            value: 16000000,
            since: 'manga-chapter:432',
            ...base,
          },
          { verdict: 'reject', relation: 'member-of', target: 'crew:arlong-pirates', ...base },
          { verdict: 'distinct', other: 'character:nami-2', ...base },
        ],
      }).success,
    ).toBe(true);
    expect(
      DecisionFile.safeParse({
        entity: 'character:nami',
        decisions: [{ verdict: 'reject', property: 'bounty', value: 1, decided_on: '2026-12-26' }],
      }).success,
    ).toBe(false);
  });
});

describe('the queue', () => {
  it('replaces an older item on the same subject, never a newer one', () => {
    const older = item({ proposed: 1, created_at: '2026-12-20T06:20:00Z' });
    const newer = item({ proposed: 2, created_at: '2026-12-26T06:20:00Z' });
    const once = upsertQueueItem(
      undefined,
      QueueFile.parse({ entity: 'character:nami', items: [older] }).entity,
      older,
    );
    expect(upsertQueueItem(once, once.entity, newer).items).toEqual([newer]);
    const stale = upsertQueueItem(upsertQueueItem(once, once.entity, newer), once.entity, older);
    expect(stale.items).toEqual([newer]);
  });

  it('reads flagged first, then spoilers, then appearances, then age', () => {
    const entries = [
      { entity: 'character:a', item: item({ created_at: '2026-12-01T00:00:00Z' }) },
      { entity: 'character:b', item: item({ created_at: '2026-12-02T00:00:00Z' }) },
      { entity: 'character:c', item: item({ kind: 'recent_spoiler', level: 'flagged' }) },
      { entity: 'character:d', item: item({ kind: 'contradiction', level: 'flagged' }) },
      { entity: 'character:e', item: item({ created_at: '2026-12-25T00:00:00Z' }) },
    ];
    const appearances: Record<string, number> = { 'character:e': 900 };
    const order = rankQueue(entries, (id) => appearances[id] ?? 1).map((e) => e.entity);
    expect(order).toEqual([
      'character:c',
      'character:d',
      'character:e',
      'character:a',
      'character:b',
    ]);
  });
});

describe('decisions', () => {
  const settled = { decided_on: '2026-12-26', reason: 'read in the chapter' };
  const decisions = DecisionFile.parse({
    entity: 'character:nami',
    decisions: [
      { verdict: 'reject', property: 'bounty', value: 99, ...settled },
      {
        verdict: 'keep',
        property: 'bounty',
        value: 16000000,
        since: 'manga-chapter:432',
        ...settled,
      },
      { verdict: 'reject', relation: 'member-of', target: 'crew:arlong-pirates', ...settled },
      { verdict: 'distinct', other: 'character:nami-2', ...settled },
    ],
  }).decisions;
  const stored = {
    properties: {
      bounty: [{ value: 16000000, since: 'manga-chapter:432' }],
    },
  };

  it('drops a rejected value and keeps a kept one', () => {
    const incoming = {
      properties: {
        bounty: [
          { value: 99, since: 'manga-chapter:600' },
          { value: 17000000, since: 'manga-chapter:432' },
          { value: 66000000, since: 'manga-chapter:1053' },
        ],
      },
      relations: [
        { type: 'member-of', target: 'crew:arlong-pirates' },
        { type: 'member-of', target: 'crew:straw-hat-pirates' },
      ],
    };
    const decided = applyDecisions(incoming, stored, decisions);
    expect(decided.properties.bounty).toEqual([
      { value: 66000000, since: 'manga-chapter:1053' },
      { value: 16000000, since: 'manga-chapter:432' },
    ]);
    expect(decided.relations).toEqual([{ type: 'member-of', target: 'crew:straw-hat-pirates' }]);
  });

  it('leaves an entity without decisions untouched', () => {
    const incoming = { properties: { bounty: [{ value: 99 }] } };
    expect(applyDecisions(incoming, stored, [] as Decision[])).toBe(incoming);
  });

  it('settles queue items a decision already answered', () => {
    expect(itemIsSettled(item({ proposed: 99, since: 'manga-chapter:600' }), decisions)).toBe(true);
    expect(itemIsSettled(item({ proposed: 66000000 }), decisions)).toBe(false);
    expect(itemIsSettled(
      item(
        { subject: { relation: 'member-of', target: 'crew:arlong-pirates' } } as Partial<QueueItem>,
      ),
      decisions,
    )).toBe(true);
    expect(itemIsSettled(
      item(
        { subject: { entity: true }, kind: 'merge', proposed: 'character:nami-2' } as Partial<
          QueueItem
        >,
      ),
      decisions,
    )).toBe(true);
  });
});
