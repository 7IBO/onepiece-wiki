/**
 * The official copy of the wiki (ADR-149): one MediaWiki export file,
 * read offline in place of the API, which Fandom's terms close to robots.
 *
 * Only articles and templates are kept. The file also holds user pages,
 * discussions and the name of whoever edited each page: none of it is
 * kept, nor are the links an article makes to a user (a translator's
 * credit), so none of it can reach a report or the corpus.
 */
import { FandomClient } from './client.ts';
import { normalizeTitle } from './registry.ts';

export type DumpPage = {
  readonly title: string;
  readonly pageId: number;
  readonly revId: number;
  readonly timestamp: string;
  readonly wikitext: string;
  /** Where the page sends its reader, when it is a redirect. */
  readonly redirect?: string;
};

export type WikiDump = {
  /** Articles and templates by title; a template keeps its prefix. */
  readonly pages: ReadonlyMap<string, DumpPage>;
  /** The latest edit in the copy: how old what we read is. */
  readonly latest: string;
};

const WIKI = 'onepiece.fandom.com';
/** Articles, and the templates that hold a main character's infobox. */
const KEPT_NAMESPACES: ReadonlySet<string> = new Set(['0', '10']);

const ENTITIES: Readonly<Record<string, string>> = {
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#039;': "'",
  '&amp;': '&',
};

/** One pass, so `&amp;lt;` stays the text `&lt;`. */
function decode(text: string): string {
  return text.replace(/&(?:lt|gt|quot|#039|amp);/g, (entity) => ENTITIES[entity] ?? entity);
}

/** Fandom's words for the pages of its members. */
const MEMBER_LINK =
  /\[\[\s*:?\s*(?:User(?:[ _]talk|[ _]blog)?|Message[ _]Wall|Special)\s*:[^\]]*\]\]/gi;

function tag(line: string, name: string): string | null {
  const open = `<${name}>`;
  const from = line.indexOf(open);
  const to = line.indexOf(`</${name}>`);
  return from === -1 || to === -1 ? null : decode(line.slice(from + open.length, to));
}

type Draft = {
  title: string;
  ns: string;
  pageId: number;
  revId: number;
  timestamp: string;
  redirect?: string;
  wikitext: string;
};

/** Reads the export line by line: the file is larger than a string can
 *  be. A copy cut short, or of another wiki, is refused whole. */
export async function readDump(lines: AsyncIterable<string>): Promise<WikiDump> {
  const pages = new Map<string, DumpPage>();
  let latest = '';
  let wiki: string | null = null;
  let complete = false;
  let page: Draft | null = null;
  let inRevision = false;
  let inContributor = false;
  let text: string[] | null = null;

  const endText = (line: string): void => {
    const end = line.indexOf('</text>');
    text?.push(end === -1 ? line : line.slice(0, end));
    if (end === -1) return;
    if (page !== null) {
      page.wikitext = decode((text ?? []).join('\n')).replace(MEMBER_LINK, '');
    }
    text = null;
  };

  for await (const line of lines) {
    if (text !== null) {
      endText(line);
      continue;
    }
    if (page === null) {
      wiki ??= tag(line, 'base');
      if (line.includes('</mediawiki>')) complete = true;
      if (line.includes('<page>')) {
        if (wiki === null || new URL(wiki).host !== WIKI) {
          throw new Error(`This copy is of ${wiki ?? 'an unnamed wiki'}, not of ${WIKI}.`);
        }
        page = { title: '', ns: '', pageId: 0, revId: 0, timestamp: '', wikitext: '' };
        inRevision = false;
      }
      continue;
    }
    if (line.includes('</page>')) {
      const { ns, ...kept } = page;
      if (KEPT_NAMESPACES.has(ns) && !kept.title.startsWith('Template:User:')) {
        pages.set(kept.title, kept);
        if (kept.timestamp > latest) latest = kept.timestamp;
      }
      page = null;
      continue;
    }
    if (line.includes('<contributor')) inContributor = true;
    if (inContributor) {
      if (line.includes('</contributor>') || line.includes('/>')) inContributor = false;
      continue;
    }
    if (line.includes('<revision>')) inRevision = true;
    else if (line.includes('<redirect ')) {
      const target = /title="([^"]*)"/.exec(line)?.[1];
      if (target !== undefined) page.redirect = decode(target);
    } else if (line.includes('<text')) {
      if (!KEPT_NAMESPACES.has(page.ns) || /<text[^>]*\/>/.test(line)) continue;
      text = [];
      endText(line.slice(line.indexOf('>', line.indexOf('<text')) + 1));
    } else {
      page.title = tag(line, 'title') ?? page.title;
      page.ns = tag(line, 'ns') ?? page.ns;
      page.timestamp = tag(line, 'timestamp') ?? page.timestamp;
      const id = tag(line, 'id');
      if (id !== null) {
        if (inRevision) page.revId = Number(id);
        else page.pageId = Number(id);
      }
    }
  }
  if (!complete) throw new Error('This copy is cut short: its last line is missing.');
  return { pages, latest };
}

async function* linesOf(path: string): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let rest = '';
  for await (const chunk of Bun.file(path).stream()) {
    const parts = (rest + decoder.decode(chunk, { stream: true })).split('\n');
    rest = parts.pop() ?? '';
    yield* parts;
  }
  yield rest + decoder.decode();
}

export async function openDump(path: string): Promise<WikiDump> {
  if (!(await Bun.file(path).exists())) throw new Error(`No copy of the wiki at ${path}.`);
  return readDump(linesOf(path));
}

/** The page a title leads to in the copy, its redirect followed once, as
 *  the wiki does. */
export function pageIn(dump: WikiDump, title: string): DumpPage | null {
  const page = dump.pages.get(normalizeTitle(title));
  if (page?.redirect === undefined) return page ?? null;
  return dump.pages.get(normalizeTitle(page.redirect)) ?? null;
}

/**
 * The client every importer takes, answered by the copy. It answers for
 * a page's text only: what the wiki computes (a rendered page, a
 * category, its recent changes) is not in the file, and asking for it
 * fails rather than reaching the site.
 */
export function dumpClient(dump: WikiDump): FandomClient {
  const answer = (url: string): unknown => {
    const params = new URL(url).searchParams;
    if (params.get('action') !== 'parse' || params.get('prop') !== 'wikitext|revid') {
      throw new Error('the copy of the wiki holds the text of its pages and nothing else');
    }
    const page = dump.pages.get(normalizeTitle(params.get('page') ?? ''));
    if (page === undefined) return { error: { code: 'missingtitle', info: 'not in the copy' } };
    return {
      parse: {
        title: page.title,
        pageid: page.pageId,
        revid: page.revId,
        wikitext: page.wikitext,
      },
    };
  };
  return new FandomClient({
    minDelayMs: 0,
    fetchImpl: ((url: string | URL | Request) =>
      Promise.resolve().then(() =>
        new Response(JSON.stringify(answer(String(url))))
      )) as typeof fetch,
  });
}
