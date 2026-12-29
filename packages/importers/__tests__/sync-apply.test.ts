import { type DecidableEntity, EntityId, QueueFile, QueueItem } from '@onepiece-wiki/schemas';
import { describe, expect, it } from 'bun:test';
import { loadCorpusOrExit } from '../../schema-engine/src/cli/load-corpus.ts';
import type { FandomRegistry } from '../src/fandom/registry.ts';
import { applyPlan, type ApplyState, type SyncWrites, tooMuch } from '../src/sync/apply.ts';
import { entityFiles } from '../src/sync/corpus.ts';
import type { SyncChange, SyncPlan } from '../src/sync/plan.ts';
import { renderPullRequest } from '../src/sync/summary.ts';

const NOW = '2026-12-29T06:00:00.000Z';
const KURO = 'character:kuro';
const QUEUE = 'data/universes/one-piece/review-queue/character/kuro.json';
const ENTITY = 'data/universes/one-piece/entities/character/kuro.json';

function item(over: Record<string, unknown> = {}, source = 'fandom-en', at = NOW): QueueItem {
  return QueueItem.parse({
    subject: { property: 'height' },
    level: 'proposed',
    kind: 'correction',
    current: 174,
    proposed: 180,
    evidence: [{
      source,
      url: 'https://onepiece.fandom.com/wiki/Kuro',
      revision: 12,
      read_at: at,
    }],
    created_at: at,
    ...over,
  });
}

const change = (
  of: QueueItem,
  over: Partial<SyncChange> = {},
): SyncChange => ({ entity: KURO, page: 'Kuro', level: of.level, item: of, ...over });

const registry: FandomRegistry = {
  pages: [{ entityId: KURO, page: 'Kuro', pageId: 1, redirects: [], lastRevId: 10 }],
};

function planOf(changes: readonly SyncChange[], over: Partial<SyncPlan> = {}): SyncPlan {
  return {
    since: NOW,
    read_at: NOW,
    counts: {
      recent_changes: 1,
      pages_followed: 1,
      pages_without_infobox: 0,
      already_settled: 0,
    },
    changes,
    judged: [{ entity: KURO, page: 'Kuro', pageId: 1, revision: 12 }],
    problems: [],
    unread: [],
    ...over,
  };
}

function apply(
  plan: SyncPlan,
  queue?: readonly QueueItem[],
  refusal: ApplyState['refusal'] = () => null,
): SyncWrites {
  return applyPlan(plan, {
    universe: 'one-piece',
    registry,
    entity: () =>
      ({
        id: KURO,
        properties: { bounty: [{ value: 16, assisted_by: 'someone' }], height: { value: 174 } },
      }) as DecidableEntity,
    queue: () =>
      queue === undefined ? undefined : { entity: EntityId.parse(KURO), items: [...queue] },
    refusal,
  }, 'fandom-en');
}

const queued = (writes: SyncWrites): readonly QueueItem[] =>
  QueueFile.parse(JSON.parse(writes.files.get(QUEUE) ?? '')).items;
const revision = (writes: SyncWrites): number | undefined => writes.registry.pages[0]?.lastRevId;

describe('applyPlan', () => {
  it('adds what is applied alone to what is stored, and moves the ledger on', () => {
    const entry = { value: 20, since: 'manga-chapter:30' };
    const bounty = item({ subject: { property: 'bounty' }, kind: 'new_value', proposed: 20 });
    const writes = apply(planOf([change(bounty, { level: 'applied', entry })]));
    expect(JSON.parse(writes.files.get(ENTITY) ?? '')).toEqual({
      id: KURO,
      properties: {
        bounty: [{ value: 16, assisted_by: 'someone' }, entry],
        height: { value: 174 },
      },
    });
    expect([...writes.files.keys()]).toEqual([ENTITY]);
    expect([writes.applied, writes.queued, revision(writes)]).toEqual([1, 0, 12]);
  });

  it('changes nothing else of a real entity file', async () => {
    const { entities } = await loadCorpusOrExit();
    const path = entities.get(KURO)?.path ?? '';
    const files = await entityFiles(entities, [KURO]);
    const entry = { value: 20, since: 'manga-chapter:30' };
    const bounty = item({ subject: { property: 'bounty' }, kind: 'new_value', proposed: 20 });
    const writes = applyPlan(planOf([change(bounty, { level: 'applied', entry })]), {
      universe: 'one-piece',
      registry,
      entity: (id) => files.get(id),
      queue: () => undefined,
      refusal: () => null,
    }, 'fandom-en');
    const before = await Bun.file(path).json();
    before.properties.bounty.push(entry);
    expect(writes.files.get(ENTITY)).toBe(`${JSON.stringify(before, null, 2)}\n`);
  });

  it('queues the rest, touches no entity, and keeps the page behind', () => {
    const writes = apply(planOf([change(item())]));
    expect([...writes.files.keys()]).toEqual([QUEUE]);
    expect(queued(writes)).toEqual([item()]);
    expect(revision(writes)).toBe(10);
  });

  it('moves the ledger on for a page with nothing to say, not for one it could not judge', () => {
    expect(revision(apply(planOf([])))).toBe(12);
    const problem = { entity: KURO, page: 'Kuro', why: 'item_invalid' } as const;
    expect(revision(apply(planOf([], { problems: [problem] })))).toBe(10);
    expect(revision(apply(planOf([], { judged: [], problems: [problem] })))).toBe(10);
  });

  it('rewrites nothing for an item that already waits', () => {
    const earlier = item({}, 'fandom-en', '2026-12-20T06:00:00.000Z');
    expect(apply(planOf([change(item())]), [earlier]).files.size).toBe(0);
  });

  it('replaces an item the page changed, and removes one it took back', () => {
    const earlier = item({ proposed: 179 }, 'fandom-en', '2026-12-20T06:00:00.000Z');
    expect(queued(apply(planOf([change(item())]), [earlier]))).toEqual([item()]);
    expect(apply(planOf([]), [earlier]).files.get(QUEUE)).toBeNull();
  });

  it('leaves the items of another source, and waits behind them', () => {
    const wikidata = item({ proposed: 181 }, 'wikidata');
    const writes = apply(planOf([change(item())]), [wikidata]);
    expect(writes.files.size).toBe(0);
    expect(writes.held).toHaveLength(1);
    expect(revision(writes)).toBe(10);
  });

  it('never removes an item another tool queued from the same source', () => {
    const merge = item({ subject: { entity: true }, kind: 'merge', proposed: 'character:other' });
    expect(apply(planOf([]), [merge]).files.size).toBe(0);
  });

  it('keeps one item a subject, the flagged one, and says what waits', () => {
    const flagged = item({ level: 'flagged', kind: 'contradiction', proposed: 190 });
    const writes = apply(planOf([change(item()), change(flagged)]));
    expect(queued(writes)).toEqual([flagged]);
    expect(writes.held.map((h) => h.entity)).toEqual([KURO]);
  });

  it('makes one item of a title corrected in two languages', () => {
    const title = item({
      subject: { property: 'name' },
      current: 'character.kuro.name',
      proposed: 'character.kuro.name',
      texts: { current: { ja: 'a', 'ja-latn': 'b' }, proposed: { ja: 'c', 'ja-latn': 'd' } },
    });
    const writes = apply(
      planOf([change(title, { locale: 'ja' }), change(title, { locale: 'ja-latn' })]),
    );
    expect(queued(writes)).toEqual([title]);
    expect(writes.held).toEqual([]);
  });

  it('holds an item the review check would refuse', () => {
    const writes = apply(planOf([change(item())]), undefined, () => 'no entity "card:3"');
    expect(writes.files.size).toBe(0);
    expect(writes.held).toEqual([{ entity: KURO, why: 'no entity "card:3"' }]);
    expect(revision(writes)).toBe(10);
  });

  it('writes a chapter that is out, and nothing for one still to come', () => {
    const emit = {
      entity: { id: 'manga-chapter:1203', type: 'manga-chapter', properties: {} },
      translations: { en: { 'manga-chapter.1203.title': 'A title' } },
    };
    const unit = item({ subject: { entity: true }, kind: 'new_entity' });
    const next = (level: SyncChange['level']): SyncWrites =>
      apply(planOf([
        change(unit, {
          entity: 'manga-chapter:1203',
          page: 'Chapter 1203',
          pageId: 9,
          emit,
          level,
        }),
      ], { judged: [] }));
    const out = next('applied');
    expect([...out.files.keys()]).toEqual([
      'data/universes/one-piece/entities/manga-chapter/1203.json',
      'data/universes/one-piece/translations/en/manga-chapter/1203.json',
    ]);
    expect(out.registry.pages.find((p) => p.entityId === 'manga-chapter:1203'))
      .toMatchObject({ page: 'Chapter 1203', pageId: 9, lastRevId: 12 });
    expect(next('flagged').files.size).toBe(0);
  });
});

describe('the stop and the text', () => {
  const none = (): undefined => undefined;

  it('refuses a run that would move more than 5 % of the pages', () => {
    const many = (n: number): SyncPlan =>
      planOf(Array.from({ length: n }, (_, i) => change(item(), { entity: `character:c${i}` })));
    expect(tooMuch(many(5), 100, none)).toBeNull();
    expect(tooMuch(many(6), 100, none)).toContain('Nothing was written');
    // What waits already is no news, and must not lock the sync.
    const waiting = (id: string): QueueFile => ({ entity: EntityId.parse(id), items: [item()] });
    expect(tooMuch(many(6), 100, waiting)).toBeNull();
    // A broken detector finds no infobox anywhere, before or after.
    const blind = planOf([]);
    const counts = { ...blind.counts, pages_without_infobox: 6 };
    expect(tooMuch({ ...blind, counts }, 100, none)).toContain('Nothing was written');
  });

  it("keeps the wiki's words inside the code block", () => {
    const page = 'x\n```\n@someone';
    const plan = planOf([], { problems: [{ entity: KURO, page, why: 'page_gone' }] });
    expect(renderPullRequest(plan, apply(plan)).split('```')).toHaveLength(3);
  });
});
