/**
 * Which followed pages a run reads: those the wiki's feed names in a
 * period, or every page whose text moved past the revision we imported.
 */
import type { FandomClient } from '../fandom/client.ts';
import type { RecentChange } from '../fandom/history.ts';
import type { FandomPageLink, FandomRegistry } from '../fandom/registry.ts';
import { tabsTopArticle } from '../fandom/tabs-top.ts';
import { detectUpdates } from '../fandom/updates.ts';

export type Touched = {
  readonly link: FandomPageLink;
  readonly base: number | 'none' | 'at_start';
};

/** The followed pages the feed names, by page id so a rename is seen,
 *  with the revision to compare from: the imported one, else the one
 *  before the period's first edit. With neither (only its template or a
 *  log moved), the page is read as it was when the period started. */
export function touchedPages(
  registry: FandomRegistry,
  feed: readonly RecentChange[],
): readonly Touched[] {
  const byId = new Map<number, RecentChange[]>();
  const byTitle = new Map<string, RecentChange[]>();
  for (const change of feed) {
    const title = tabsTopArticle(change.title) ?? change.title;
    byTitle.set(title, [...byTitle.get(title) ?? [], change]);
    if (change.pageId !== 0) {
      byId.set(change.pageId, [...byId.get(change.pageId) ?? [], change]);
    }
  }
  return registry.pages.flatMap((link) => {
    const changes = [...byTitle.get(link.page) ?? [], ...byId.get(link.pageId) ?? []];
    if (changes.length === 0) return [];
    const own = changes.filter((c) => tabsTopArticle(c.title) === null)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const first = own.find((c) => c.created || c.oldRevId !== 0);
    const base = link.lastRevId ?? (first?.created === true ? 'none' : first?.oldRevId);
    return [{ link, base: base ?? 'at_start' }];
  });
}

/**
 * The followed pages behind Fandom, whenever they changed: a day no run
 * finished, or a page left behind because its changes wait for a human,
 * comes back by itself. The feed only tells which templates moved, since
 * the ledger keeps no revision for them. A page never imported is compared
 * with nothing: all it says that we do not hold is proposed.
 */
export async function pagesBehind(
  client: FandomClient,
  registry: FandomRegistry,
  feed: readonly RecentChange[],
): Promise<readonly Touched[]> {
  const { entries } = await detectUpdates(client, registry);
  const behind = new Set(entries.filter((e) => e.status !== 'unchanged').map((e) => e.entityId));
  const boxMoved = new Map<string, string>();
  for (const { title, timestamp } of feed) {
    const article = tabsTopArticle(title);
    if (article !== null && timestamp > (boxMoved.get(article) ?? '')) {
      boxMoved.set(article, timestamp);
    }
  }
  return registry.pages
    .filter((link) =>
      behind.has(link.entityId)
      || (boxMoved.get(link.page) ?? '') > (link.lastImportedAt ?? '')
    )
    .map((link) => ({ link, base: link.lastRevId ?? 'none' }));
}
