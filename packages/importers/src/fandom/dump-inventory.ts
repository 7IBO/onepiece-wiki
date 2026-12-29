/**
 * What the copy of the wiki holds that we do not, told by kind of page,
 * and the missing characters ranked by the chapters they are in. It
 * reads and counts; it writes no entity.
 */
import { detectKind, type MapperKind } from './crawl.ts';
import { type DumpPage, pageIn, type WikiDump } from './dump.ts';
import { type NameReveal, nameReveal } from './name-reveal.ts';
import { buildTitleIndex, extractWikiLinks, type FandomRegistry } from './registry.ts';
import { joinTabsTop, tabsTopArticle, tabsTopTemplate } from './tabs-top.ts';

export type MissingCharacter = {
  readonly page: string;
  /** Chapters whose list of characters names the page, in order. */
  readonly chapters: number;
  readonly first: number | null;
  readonly last: number | null;
  /** Dated only when `named`: a hint or null waits for a human. */
  readonly name: NameReveal | null;
};

export type DumpInventory = {
  readonly latest: string;
  readonly kinds: readonly {
    readonly kind: MapperKind;
    readonly pages: number;
    readonly missing: number;
  }[];
  /** Kinds of page no mapper reads yet, most frequent first. */
  readonly unread: readonly { readonly box: string; readonly pages: number; }[];
  readonly characters: readonly MissingCharacter[];
};

/** Chapter 0 is a prologue printed after chapter 562: no first chapter. */
const CHAPTER = /^Chapter ([1-9]\d*)$/;
const CHARACTER_TABLE = /\{\|[^\n]*CharTable[\s\S]*?\n\|\}/i;

/** The pages a chapter's « Characters » table lists. Each entry's first
 *  link is the character; the ones after it are comments. */
export function listedCharacters(wikitext: string): readonly string[] {
  const table = CHARACTER_TABLE.exec(wikitext)?.[0] ?? '';
  return table.split('\n').flatMap((line) => {
    if (!/^\s*[|!]?\s*\*/.test(line)) return [];
    const [first] = extractWikiLinks(line);
    return first === undefined ? [] : [first];
  });
}

/** Chapters by character page, a redirect counted with its target. */
export function chaptersByCharacter(dump: WikiDump): ReadonlyMap<string, readonly number[]> {
  const out = new Map<string, Set<number>>();
  for (const page of dump.pages.values()) {
    const chapter = CHAPTER.exec(page.title)?.[1];
    if (chapter === undefined) continue;
    for (const link of listedCharacters(page.wikitext)) {
      const title = pageIn(dump, link)?.title;
      if (title === undefined) continue;
      const seen = out.get(title) ?? new Set();
      seen.add(Number(chapter));
      out.set(title, seen);
    }
  }
  return new Map([...out].map(([title, seen]) => [title, [...seen].sort((a, b) => a - b)]));
}

/** An article's text with its infobox, wherever the wiki keeps it. */
function fullText(dump: WikiDump, page: DumpPage): string {
  const template = tabsTopTemplate(page.wikitext);
  const box = template === null ? null : pageIn(dump, template);
  return box === null ? page.wikitext : joinTabsTop(box.wikitext, page.wikitext);
}

/** « Nami/Gallery » carries Nami's infobox and is no other character;
 *  « Vegapunk/Lilith » has her own. */
function isSubpage(page: DumpPage): boolean {
  const template = tabsTopTemplate(page.wikitext);
  return template !== null && page.title.includes('/') && tabsTopArticle(template) !== page.title;
}

export function inventory(dump: WikiDump, registry: FandomRegistry): DumpInventory {
  const followedIds = new Set(registry.pages.map((p) => p.pageId));
  const followed = buildTitleIndex(registry);
  const chapters = chaptersByCharacter(dump);
  const kinds = new Map<MapperKind, { pages: number; missing: number; }>();
  const unread = new Map<string, number>();
  const characters: MissingCharacter[] = [];

  for (const page of dump.pages.values()) {
    if (page.redirect !== undefined || page.title.startsWith('Template:')) continue;
    if (isSubpage(page)) continue;
    const text = fullText(dump, page);
    const found = detectKind(text);
    if (found.kind === 'none') continue;
    if (found.kind === 'unknown') {
      const box = found.box.toLowerCase();
      unread.set(box, (unread.get(box) ?? 0) + 1);
      continue;
    }
    const count = kinds.get(found.kind) ?? { pages: 0, missing: 0 };
    kinds.set(found.kind, count);
    count.pages += 1;
    // By id too: a page renamed since the import is still ours.
    if (followed.has(page.title) || followedIds.has(page.pageId)) continue;
    count.missing += 1;
    if (found.kind !== 'character') continue;
    const seen = chapters.get(page.title) ?? [];
    characters.push({
      page: page.title,
      chapters: seen.length,
      first: seen[0] ?? null,
      last: seen.at(-1) ?? null,
      name: nameReveal(page.title, text),
    });
  }
  return {
    latest: dump.latest,
    kinds: [...kinds].map(([kind, count]) => ({ kind, ...count }))
      .sort((a, b) => b.missing - a.missing),
    unread: [...unread].map(([box, pages]) => ({ box, pages })).sort((a, b) => b.pages - a.pages),
    characters: characters.sort((a, b) =>
      b.chapters - a.chapters || a.page.localeCompare(b.page, 'en')
    ),
  };
}

/** The inventory for a human: counts, then the characters in order. */
export function renderInventory(found: DumpInventory, top = 100): string {
  const inStory = found.characters.filter((c) => c.chapters > 0);
  const dated = inStory.filter((c) => c.name?.by === 'named');
  return [
    `# What the copy of the wiki holds that we do not`,
    '',
    `Latest edit in the copy: ${found.latest.slice(0, 10)}.`,
    '',
    '| Kind | Pages | Missing here |',
    '|---|---|---|',
    ...found.kinds.map((k) => `| ${k.kind} | ${k.pages} | ${k.missing} |`),
    '',
    `Kinds no mapper reads: ${found.unread.map((u) => `${u.box} (${u.pages})`).join(', ')}.`,
    '',
    `${found.characters.length} characters missing, ${inStory.length} of them in at least one `
    + `chapter. The page of ${dated.length} of those says where the name is given; the others `
    + `wait for a human to date it, from a hint where there is one.`,
    '',
    '| Character | Chapters | First | Name given |',
    '|---|---|---|---|',
    ...inStory.slice(0, top).map((c) =>
      `| ${c.page} | ${c.chapters} | ${c.first} | ${
        c.name === null
          ? 'to date'
          : c.name.by === 'named'
          ? c.name.source
          : `to date, see ${c.name.source}`
      } |`
    ),
    '',
  ].join('\n');
}
