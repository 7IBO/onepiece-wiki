/**
 * What changed on Fandom, and what a page said at a given revision:
 * the two readings the daily sync compares. Every call goes through the
 * client, so its one request per second holds here too.
 */
import type { FandomClient } from './client.ts';

export type RecentChange = {
  readonly title: string;
  readonly pageId: number;
  /** Revision before this change; 0 for a page just created or a log. */
  readonly oldRevId: number;
  readonly timestamp: string;
  /** The change created the page. */
  readonly created: boolean;
};

export type PageRevision = {
  readonly title: string;
  readonly pageId: number;
  readonly revId: number;
  readonly timestamp: string;
  readonly wikitext: string;
};

export type LatestPages = {
  readonly pages: ReadonlyMap<string, PageRevision>;
  readonly redirects: ReadonlyMap<string, string>;
  readonly missing: ReadonlySet<string>;
};

/** Full texts asked in one call: 50 is the API's limit, and 25 keeps an
 *  answer well under its size limit. */
const TEXTS_PER_CALL = 25;
/** 500 changes a call; the wiki keeps 90 days, about 15 calls. */
const MAX_CALLS = 40;

type Envelope = {
  readonly continue?: Readonly<Record<string, string>>;
  readonly query?: {
    readonly recentchanges?: readonly {
      title?: string;
      pageid?: number;
      old_revid?: number;
      type?: string;
      timestamp?: string;
    }[];
    readonly redirects?: readonly { from?: string; to?: string; }[];
    readonly pages?: readonly {
      title?: string;
      pageid?: number;
      missing?: boolean;
      revisions?: readonly {
        revid?: number;
        timestamp?: string;
        slots?: { main?: { content?: string; }; };
      }[];
    }[];
  };
};

/** Every answer of one query, following its continuation to the end. */
async function queryAll(
  client: FandomClient,
  params: Readonly<Record<string, string>>,
): Promise<readonly Envelope[]> {
  const answers: Envelope[] = [];
  let next: Readonly<Record<string, string>> | undefined = {};
  while (next !== undefined) {
    if (answers.length >= MAX_CALLS) {
      throw new Error(`Fandom answered in more than ${MAX_CALLS} parts: ask for a shorter period.`);
    }
    // eslint-disable-next-line no-await-in-loop
    const answer = (await client.query({ ...params, ...next })) as Envelope;
    answers.push(answer);
    next = answer.continue;
  }
  return answers;
}

/** Edits, creations, moves and deletions of articles and templates since
 *  `sinceIso`, newest first. Templates count because a main character's
 *  infobox lives in one (`tabs-top.ts`). */
export async function recentChanges(
  client: FandomClient,
  sinceIso: string,
): Promise<readonly RecentChange[]> {
  const answers = await queryAll(client, {
    list: 'recentchanges',
    rcnamespace: '0|10',
    rctype: 'edit|new|log',
    rcprop: 'title|ids|timestamp',
    rclimit: '500',
    rcend: sinceIso,
  });
  // An answer with no list is a refusal, not a quiet day.
  if (answers.some((a) => a.query?.recentchanges === undefined)) {
    throw new Error('Fandom answered without its list of changes.');
  }
  return answers.flatMap((a) => a.query?.recentchanges ?? []).flatMap((c) =>
    c.title === undefined ? [] : [{
      title: c.title,
      pageId: c.pageid ?? 0,
      oldRevId: c.old_revid ?? 0,
      timestamp: c.timestamp ?? '',
      created: c.type === 'new',
    }]
  );
}

function revisionsOf(answers: readonly Envelope[]): PageRevision[] {
  const out: PageRevision[] = [];
  for (const page of answers.flatMap((a) => a.query?.pages ?? [])) {
    for (const revision of page.revisions ?? []) {
      const wikitext = revision.slots?.main?.content;
      if (page.title === undefined || revision.revid === undefined || wikitext === undefined) {
        continue;
      }
      out.push({
        title: page.title,
        pageId: page.pageid ?? 0,
        revId: revision.revid,
        timestamp: revision.timestamp ?? '',
        wikitext,
      });
    }
  }
  return out;
}

const WITH_TEXT = { prop: 'revisions', rvslots: 'main', rvprop: 'ids|timestamp|content' };

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** The text of each revision asked. One the wiki hides or deleted is
 *  absent from the map: the caller says so, it is never taken as empty. */
export async function readRevisions(
  client: FandomClient,
  revIds: readonly number[],
): Promise<ReadonlyMap<number, PageRevision>> {
  const out = new Map<number, PageRevision>();
  for (const batch of chunks([...new Set(revIds)], TEXTS_PER_CALL)) {
    // eslint-disable-next-line no-await-in-loop
    const answers = await queryAll(client, { ...WITH_TEXT, revids: batch.join('|') });
    for (const revision of revisionsOf(answers)) out.set(revision.revId, revision);
  }
  return out;
}

/** The current text of each page, with the redirects followed and the
 *  titles the wiki no longer has. */
export async function readLatest(
  client: FandomClient,
  titles: readonly string[],
): Promise<LatestPages> {
  const pages = new Map<string, PageRevision>();
  const redirects = new Map<string, string>();
  const missing = new Set<string>();
  for (const batch of chunks([...new Set(titles)], TEXTS_PER_CALL)) {
    // eslint-disable-next-line no-await-in-loop
    const answers = await queryAll(client, {
      ...WITH_TEXT,
      titles: batch.join('|'),
      redirects: '1',
    });
    for (const revision of revisionsOf(answers)) pages.set(revision.title, revision);
    for (const answer of answers) {
      for (const page of answer.query?.pages ?? []) {
        if (page.missing === true && page.title !== undefined) missing.add(page.title);
      }
      for (const { from, to } of answer.query?.redirects ?? []) {
        if (from !== undefined && to !== undefined) redirects.set(from, to);
      }
    }
  }
  return { pages, redirects, missing };
}

/** A page as it read at `iso`, or null when it did not exist yet. */
export async function readAt(
  client: FandomClient,
  title: string,
  iso: string,
): Promise<PageRevision | null> {
  const answer = await client.query({
    ...WITH_TEXT,
    titles: title,
    rvlimit: '1',
    rvdir: 'older',
    rvstart: iso,
  }) as Envelope;
  return revisionsOf([answer])[0] ?? null;
}
