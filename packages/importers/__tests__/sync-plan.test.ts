import type { DecidableEntity, Decision } from '@onepiece-wiki/schemas';
import { describe, expect, it } from 'bun:test';
import { join } from 'node:path';
import { FandomClient } from '../src/fandom/client.ts';
import { buildMappers } from '../src/fandom/crawl.ts';
import { recentChanges } from '../src/fandom/history.ts';
import { buildTitleIndex, type FandomRegistry } from '../src/fandom/registry.ts';
import { parseSyncArgs } from '../src/sync/args.ts';
import { planSync, type SyncPlan } from '../src/sync/plan.ts';
import { renderPlan } from '../src/sync/summary.ts';

/** Each title's revisions, oldest first; the last one is the live text. */
type Wiki = {
  readonly pages: Readonly<Record<string, readonly (readonly [number, string])[]>>;
  readonly redirects?: Readonly<Record<string, string>>;
  readonly rendered?: Readonly<Record<string, string>>;
  readonly changed: readonly {
    title: string;
    pageid?: number;
    old_revid: number;
    type?: string;
  }[];
};

const STAMP = '2026-12-28T10:00:00Z';

function answer(wiki: Wiki, params: URLSearchParams): unknown {
  const get = (key: string): string => params.get(key) ?? '';
  if (get('action') === 'parse') {
    return { parse: { title: get('page'), pageid: 1, text: wiki.rendered?.[get('page')] ?? '' } };
  }
  if (get('list') === 'recentchanges') {
    return { query: { recentchanges: wiki.changed.map((c) => ({ ...c, timestamp: STAMP })) } };
  }
  const page = (title: string, revision: readonly [number, string] | undefined): unknown =>
    revision === undefined ? { title, missing: true } : {
      title,
      pageid: Object.keys(wiki.pages).indexOf(title) + 1,
      revisions: [{
        revid: revision[0],
        timestamp: STAMP,
        slots: { main: { content: revision[1] } },
      }],
    };
  if (params.has('revids')) {
    const asked = new Set(get('revids').split('|').map(Number));
    return {
      query: {
        pages: Object.entries(wiki.pages).flatMap(([title, revisions]) =>
          revisions.filter(([id]) => asked.has(id)).map((r) => page(title, r))
        ),
      },
    };
  }
  const titles = get('titles').split('|');
  const redirects = titles.flatMap((from) => {
    const to = wiki.redirects?.[from];
    return to === undefined ? [] : [{ from, to }];
  });
  return {
    query: {
      redirects,
      pages: titles.map((asked) => {
        const title = wiki.redirects?.[asked] ?? asked;
        const revisions = wiki.pages[title];
        // Asked as of a date, the fake wiki answers its first revision.
        const old = params.has('rvstart') && get('rvstart') < STAMP;
        return page(title, old ? revisions?.[0] : revisions?.at(-1));
      }),
    },
  };
}

function clientOf(wiki: Wiki): FandomClient {
  return new FandomClient({
    minDelayMs: 0,
    fetchImpl: ((url: string | URL | Request) =>
      Promise.resolve(
        new Response(JSON.stringify(answer(wiki, new URL(String(url)).searchParams))),
      )) as typeof fetch,
  });
}

const kuro = (bounty: string): string =>
  `{{Char Box\n| ename = Kuro\n| first = [[Chapter 23]]\n| bounty = ${bounty}\n}}`;
const OLD = '{{B}}16,000,000{{Qref|chap=24}}';
const NEW = '{{B}}20,000,000{{Qref|chap=30}}';

const KURO = {
  type: 'character',
  id: 'character:kuro',
  properties: { bounty: [{ value: 16_000_000, since: 'manga-chapter:24' }] },
  relations: [],
} as unknown as DecidableEntity;

async function plan(
  wiki: Wiki,
  options: {
    decisions?: readonly Decision[];
    latest?: number;
    page?: string;
    neverImported?: boolean;
    scope?: 'period' | 'behind';
  } = {},
): Promise<SyncPlan> {
  const registry: FandomRegistry = {
    pages: [{
      entityId: 'character:kuro',
      page: options.page ?? 'Kuro',
      pageId: 1,
      redirects: [],
      ...(options.neverImported === true
        ? {}
        : { lastRevId: 10, lastImportedAt: '2026-09-01T00:00:00Z' }),
    }],
  };
  const titleIndex = buildTitleIndex(registry);
  return planSync({
    client: clientOf(wiki),
    registry,
    corpus: {
      entity: (id) => id === 'character:kuro' ? KURO : undefined,
      texts: () => Promise.resolve(() => ({ en: 'Kuro' })),
      decisions: () => options.decisions ?? [],
      units: {
        releasedAt: (id) => id.startsWith('manga-chapter:') ? '1998-01-01' : undefined,
        latest: (type) => type === 'manga-chapter' ? options.latest ?? null : null,
      },
    },
    mappers: buildMappers({ titleIndex }, { titleIndex }),
    rules: {
      recent_days: 14,
      numbered: [{ rule: 'new-chapter', entity_type: 'manga-chapter', page: 'Chapter' }],
      applied: [{ rule: 'higher-cited-value', entity_type: 'character', property: 'bounty' }],
    },
    source: 'fandom-en',
    scope: options.scope ?? 'period',
    since: '2026-12-28T00:00:00.000Z',
    now: '2026-12-29T00:00:00.000Z',
  });
}

const edit = { title: 'Kuro', pageid: 1, old_revid: 10 };

describe('planSync', () => {
  it('compares a changed page with the imported revision', async () => {
    const result = await plan({
      pages: { Kuro: [[10, kuro(OLD)], [12, kuro(`${OLD}<br>${NEW}`)]] },
      changed: [edit, { title: 'Someone Else', pageid: 99, old_revid: 3 }],
    });
    expect(result.problems).toEqual([]);
    expect(result.counts).toMatchObject({ recent_changes: 2, pages_followed: 1 });
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0]).toMatchObject({
      entity: 'character:kuro',
      level: 'applied',
      rule: 'higher-cited-value',
      item: {
        subject: { property: 'bounty' },
        proposed: 20_000_000,
        since: 'manga-chapter:30',
        evidence: [{ source: 'fandom-en', revision: 12, says: 20_000_000 }],
      },
    });
    expect(renderPlan(result)).toContain('APPLIED (1)');
  });

  it('finds a page left behind that the feed no longer names', async () => {
    const pages = { Kuro: [[10, kuro(OLD)], [12, kuro(`${OLD}<br>${NEW}`)]] } as const;
    const late = await plan({ pages, changed: [] }, { scope: 'behind' });
    expect(late.changes.map((c) => c.item.proposed)).toEqual([20_000_000]);
    expect(late.judged).toEqual([
      { entity: 'character:kuro', page: 'Kuro', pageId: 1, revision: 12 },
    ]);
    const same = await plan({ pages: { Kuro: [[10, kuro(OLD)]] }, changed: [] }, {
      scope: 'behind',
    });
    expect(same.counts.pages_followed).toBe(0);
    const never = await plan({ pages: { Kuro: [[10, kuro(NEW)]] }, changed: [] }, {
      scope: 'behind',
      neverImported: true,
    });
    expect(never.changes.map((c) => c.level)).not.toContain('applied');
    expect(never.changes.map((c) => c.item.proposed)).toContain(20_000_000);
    // Its box moved, and the ledger has no revision for a template.
    const box = await plan({
      pages: {
        Kuro: [[10, '{{Kuro Tabs Top}}']],
        'Template:Kuro Tabs Top': [[20, kuro(OLD)], [21, kuro(`${OLD}<br>${NEW}`)]],
      },
      changed: [{ title: 'Template:Kuro Tabs Top', pageid: 2, old_revid: 20 }],
    }, { scope: 'behind' });
    expect(box.changes.map((c) => c.item.proposed)).toEqual([20_000_000]);
  });

  it('leaves out what a human already settled', async () => {
    const result = await plan({
      pages: { Kuro: [[10, kuro(OLD)], [12, kuro(`${OLD}<br>${NEW}`)]] },
      changed: [edit],
    }, {
      decisions: [{
        verdict: 'reject',
        property: 'bounty',
        value: 20_000_000,
        decided_on: '2026-12-01',
        reason: 'a misprint',
      }],
    });
    expect(result.changes).toEqual([]);
    expect(result.counts.already_settled).toBe(1);
  });

  it('reads a main character through the template that changed', async () => {
    const page = '{{Kuro Tabs Top}}\nText.';
    const result = await plan({
      pages: {
        Kuro: [[10, page]],
        'Template:Kuro Tabs Top': [[20, kuro(OLD)], [21, kuro(`${OLD}<br>${NEW}`)]],
      },
      changed: [{ title: 'Template:Kuro Tabs Top', pageid: 2, old_revid: 20 }],
    });
    expect(result.problems).toEqual([]);
    expect(result.changes.map((c) => c.item.proposed)).toEqual([20_000_000]);
  });

  it('compares a page with no known revision with the start of the period', async () => {
    const template = 'Template:Kuro Tabs Top';
    const edited = await plan({
      pages: {
        Kuro: [[10, '{{Kuro Tabs Top}}']],
        [template]: [[20, kuro(NEW)], [21, `${kuro(NEW)} `]],
      },
      changed: [{ title: template, pageid: 2, old_revid: 20 }],
    }, { neverImported: true });
    // Our own bounty differs from the page's, and nobody changed it there.
    expect([edited.problems, edited.changes]).toEqual([[], []]);
    const protectedFirst = await plan({
      pages: { Kuro: [[10, kuro(NEW)], [12, `${kuro(NEW)} `]] },
      changed: [{ ...edit, type: 'edit' }, { ...edit, old_revid: 0, type: 'log' }],
    }, { neverImported: true });
    expect([protectedFirst.problems, protectedFirst.changes]).toEqual([[], []]);
  });

  it('never takes a whole page for new when the old one had no box to read', async () => {
    const unreadable = await plan({
      pages: { Kuro: [[10, 'Vandalised.'], [12, kuro(`${OLD}<br>${NEW}`)]] },
      changed: [edit],
    });
    expect([unreadable.changes, unreadable.problems.map((p) => p.why)])
      .toEqual([[], ['revision_unreadable']]);
    // The box moved out of its template, and says the same.
    const moved = await plan({
      pages: {
        Kuro: [[10, '{{Kuro Tabs Top}}'], [12, kuro(`${OLD}<br>${NEW}`)]],
        'Template:Kuro Tabs Top': [[20, kuro(`${OLD}<br>${NEW}`)]],
      },
      changed: [edit],
    });
    expect([moved.changes, moved.problems]).toEqual([[], []]);
    const created = await plan({
      pages: { Kuro: [[12, kuro(`${OLD}<br>${NEW}`)]] },
      changed: [{ ...edit, old_revid: 0, type: 'new' }],
    }, { neverImported: true });
    expect(created.changes.map((c) => c.level)).not.toContain('applied');
    expect(created.changes.length).toBeGreaterThan(0);
  });

  it('flags a rename, and reads the page under its new title', async () => {
    const result = await plan({
      pages: { Kuro: [[10, kuro(OLD)]] },
      redirects: { Klahadore: 'Kuro' },
      changed: [{ title: 'Klahadore', pageid: 1, old_revid: 0 }],
    }, { page: 'Klahadore' });
    expect(result.changes.map((c) => [c.level, c.item.kind, c.item.proposed])).toEqual([
      ['flagged', 'rename', 'Kuro'],
    ]);
  });

  it('says which pages it could not judge', async () => {
    const why = async (wiki: Wiki, page?: string): Promise<string[]> =>
      (await plan(wiki, page === undefined ? {} : { page })).problems.map((p) => p.why);
    expect(await why({ pages: {}, changed: [edit] })).toEqual(['page_gone']);
    expect(await why({ pages: { Kuro: [[12, kuro(OLD)]] }, changed: [edit] }))
      .toEqual(['revision_unreadable']);
    expect(await why({ pages: { Kuro: [[10, kuro(OLD)], [12, 'Blanked.']] }, changed: [edit] }))
      .toEqual(['infobox_gone']);
    expect(
      await why({
        pages: { Other: [[1, 'x']], Kuro: [[10, kuro(OLD)]] },
        redirects: { Klahadore: 'Kuro' },
        changed: [{ ...edit, title: 'Klahadore' }],
      }, 'Klahadore'),
    ).toEqual(['other_page']);
    // Our page moved away, and another took its title.
    expect(
      await why({
        pages: { Other: [[1, 'x']], Kuro: [[10, kuro(OLD)], [12, kuro(NEW)]] },
        changed: [edit],
      }),
    ).toEqual(['other_page']);
    // The article calls a template that is gone.
    expect(await why({ pages: { Kuro: [[10, '{{Kuro Tabs Top}}']] }, changed: [edit] }))
      .toEqual(['infobox_gone']);
  });
});

describe('new chapters', () => {
  const box = (title: string): string =>
    `{{Chapter Box\n| title = ${title}\n| ename = ${title}\n| jname = TBA\n| rname = TBA\n}}`;
  // The page as Fandom renders it: the date is nowhere in the wikitext.
  const fixture = join(import.meta.dir, 'fixtures/rendered/Chapter_1044.infobox.html');
  const html = async (date: string): Promise<string> =>
    (await Bun.file(fixture).text()).replaceAll('March 28, 2022', date);
  const next = async (title: string, date: string): Promise<SyncPlan> =>
    plan({
      pages: { 'Chapter 1044': [[50, box(title)]] },
      rendered: { 'Chapter 1044': await html(date) },
      changed: [],
    }, { latest: 1043 });

  it('applies one that is out and titled', async () => {
    const [change] = (await next('To the Grand Line', 'December 7, 2026')).changes;
    expect(change).toMatchObject({
      entity: 'manga-chapter:1044',
      level: 'applied',
      rule: 'new-chapter',
      item: { kind: 'new_entity' },
    });
    expect(change?.emit?.entity['properties']).toMatchObject({
      released_at: { value: '2026-12-07' },
    });
    // The Japanese « TBA » is dropped, not written.
    expect(change?.emit?.translations).toMatchObject({ ja: {}, 'ja-latn': {} });
    expect(JSON.stringify(change?.emit)).not.toContain('TBA');
  });

  it('flags one still to come, and proposes one with no title yet', async () => {
    const [announced] = (await next('To the Grand Line', 'January 4, 2027')).changes;
    expect(announced).toMatchObject({ level: 'flagged', item: { kind: 'unreleased' } });
    const [untitled] = (await next('TBA', 'December 7, 2026')).changes;
    expect(untitled?.level).toBe('proposed');
  });
});

describe('the feed and the flags', () => {
  it('follows the continuation to the end', async () => {
    const asked: string[] = [];
    const client = new FandomClient({
      minDelayMs: 0,
      fetchImpl: ((url: string | URL | Request) => {
        const next = new URL(String(url)).searchParams.get('rccontinue');
        asked.push(next ?? 'first');
        const recentchanges = [{ title: next ?? 'A', timestamp: STAMP }];
        return Promise.resolve(
          new Response(JSON.stringify({
            query: { recentchanges },
            ...(next === null ? { continue: { rccontinue: 'B', continue: '-||' } } : {}),
          })),
        );
      }) as typeof fetch,
    });
    const feed = await recentChanges(client, '2026-12-28T00:00:00Z');
    expect(feed.map((c) => c.title)).toEqual(['A', 'B']);
    expect(asked).toEqual(['first', 'B']);
  });

  it('refuses an answer with no list of changes', async () => {
    const client = new FandomClient({
      minDelayMs: 0,
      fetchImpl: (() => Promise.resolve(new Response('{}'))) as unknown as typeof fetch,
    });
    await expect(recentChanges(client, '2026-12-28T00:00:00Z')).rejects.toThrow('without its list');
  });

  it('reads a day by default and refuses what the feed no longer holds', () => {
    const now = new Date('2026-12-29T00:00:00Z');
    expect(parseSyncArgs([], now)).toEqual({
      scope: 'period',
      write: false,
      since: new Date('2026-12-28T00:00:00Z'),
      out: null,
    });
    expect(parseSyncArgs(['--write'], now)).toMatchObject({ scope: 'behind', write: true });
    expect(parseSyncArgs(['--behind', '--out', '/x'], now))
      .toMatchObject({ scope: 'behind', write: false, out: '/x' });
    expect(parseSyncArgs(['--days', '7', '--out', '/x'], now).out).toBe('/x');
    for (
      const bad of [
        ['--days', '90'],
        ['--days', '0'],
        ['--days', 'x'],
        ['--since', 'hier'],
        ['--since', '2027-01-01'],
        ['--days', '1', '--since', '2026-12-01'],
        ['--write', 'yes'],
        ['--write', '--days', '1'],
        ['--out'],
      ]
    ) expect(() => parseSyncArgs(bad, now)).toThrow();
  });
});
