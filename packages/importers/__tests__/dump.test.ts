import { describe, expect, it } from 'bun:test';
import { FandomClient } from '../src/fandom/client.ts';
import {
  chaptersByCharacter,
  inventory,
  listedCharacters,
  renderInventory,
} from '../src/fandom/dump-inventory.ts';
import { dumpClient, pageIn, readDump, type WikiDump } from '../src/fandom/dump.ts';
import { isFandom } from '../src/fandom/live-read.ts';
import { fetchWithInfobox } from '../src/fandom/tabs-top.ts';

type Fixture = {
  readonly title: string;
  readonly id: number;
  readonly text: string;
  readonly ns?: number;
  readonly redirect?: string;
};

const escape = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The layout of a real export, written by hand: no page of the wiki. */
function exportOf(
  pages: readonly Fixture[],
  base = 'http://onepiece.fandom.com/wiki/Main',
): string {
  return `<mediawiki version="0.11" xml:lang="en">
  <siteinfo>
    <sitename>Test Wiki</sitename>
    <base>${base}</base>
  </siteinfo>
${
    pages.map((p) =>
      `  <page>
    <title>${escape(p.title)}</title>
    <ns>${p.ns ?? 0}</ns>
    <id>${p.id}</id>
${p.redirect === undefined ? '' : `    <redirect title="${escape(p.redirect)}" />\n`}    <revision>
      <id>${p.id * 10}</id>
      <parentid>1</parentid>
      <timestamp>2026-08-0${(p.id % 9) + 1}T10:00:00Z</timestamp>
      <contributor>
        <username>Some Editor</username>
        <id>999</id>
      </contributor>
      <comment>an edit</comment>
      <model>wikitext</model>
      <text bytes="9" xml:space="preserve">${escape(p.text)}</text>
    </revision>
  </page>`
    ).join('\n')
  }
</mediawiki>
`;
}

async function* lines(text: string): AsyncGenerator<string> {
  yield* text.split('\n');
}
const read = (pages: readonly Fixture[]): Promise<WikiDump> => readDump(lines(exportOf(pages)));

const character = (name: string, extra = ''): string =>
  `{{Char Box\n| ename = ${name}\n| first = [[Chapter 1]]{{Qref|chap=1|Debut.}}\n}}\n${extra}`;
const chapter = (...entries: readonly string[]): string =>
  `{{Chapter Box}}\n{| class="CharTable"\n! Pirates\n|-\n|\n;[[A Crew]]\n${
    entries.map((e) => `*${e}`).join('\n')
  }\n|}\n`;

describe('readDump', () => {
  it('reads a page with its ids, its date and its text as written', async () => {
    const text = 'One & "two" <br/>\nthree &lt; four';
    const { pages, latest } = await read([{ title: 'A & B', id: 3, text }]);
    expect(pages.get('A & B')).toEqual({
      title: 'A & B',
      pageId: 3,
      revId: 30,
      timestamp: '2026-08-04T10:00:00Z',
      wikitext: text,
    });
    expect(latest).toBe('2026-08-04T10:00:00Z');
  });

  it('keeps articles and templates, and nothing about the people who edit', async () => {
    const dump = await read([
      { title: 'Page', id: 1, text: 'x' },
      { title: 'Template:Box', id: 2, ns: 10, text: 'y' },
      { title: 'User:Someone', id: 3, ns: 2, text: 'about me' },
      { title: 'Talk:Page', id: 4, ns: 1, text: 'hello\nthere' },
    ]);
    expect([...dump.pages.keys()]).toEqual(['Page', 'Template:Box']);
    expect(JSON.stringify([...dump.pages.values()])).not.toContain('Some Editor');
  });

  it('drops the links an article makes to a member', async () => {
    const text = '|translator=[[User_talk:Some One|Some One]] of [[A Crew]]';
    const dump = await read([{ title: 'Page', id: 1, text }]);
    expect(dump.pages.get('Page')?.wikitext).toBe('|translator= of [[A Crew]]');
  });

  it('follows a redirect once', async () => {
    const dump = await read([
      { title: 'Old', id: 1, text: '#REDIRECT [[New]]', redirect: 'New' },
      { title: 'New', id: 2, text: 'here' },
    ]);
    expect(pageIn(dump, 'old')?.title).toBe('New');
    expect(pageIn(dump, 'Nobody')).toBeNull();
  });

  it('refuses a copy cut short, or of another wiki', async () => {
    const whole = exportOf([{ title: 'Page', id: 1, text: 'x' }]);
    await expect(readDump(lines(whole.replace('</mediawiki>', '')))).rejects.toThrow('cut short');
    const other = exportOf([{ title: 'Page', id: 1, text: 'x' }], 'http://naruto.fandom.com/wiki/');
    await expect(readDump(lines(other))).rejects.toThrow('naruto');
  });
});

describe('dumpClient', () => {
  it('gives the importers a page, its infobox joined from its template', async () => {
    const client = dumpClient(
      await read([
        { title: 'Hero', id: 1, text: '{{Hero Tabs Top}}\nStory.' },
        { title: 'Template:Hero Tabs Top', id: 2, ns: 10, text: character('Hero') },
      ]),
    );
    const page = await fetchWithInfobox(client, 'Hero');
    expect(page).toMatchObject({ title: 'Hero', pageId: 1, revId: 10 });
    expect(page.wikitext).toContain('Char Box');
    await expect(client.fetchParse('Nobody')).rejects.toThrow('missingtitle');
  });

  it('fails on what the copy does not hold instead of reaching the site', async () => {
    const client = dumpClient(await read([{ title: 'Page', id: 1, text: 'x' }]));
    await expect(client.fetchRendered('Page')).rejects.toThrow('nothing else');
    await expect(client.categoryMembers('Humans')).rejects.toThrow('nothing else');
  });
});

describe('a client given nothing to read', () => {
  it('knows Fandom by its addresses', () => {
    expect(isFandom('https://onepiece.fandom.com/fr/wiki/X')).toBe(true);
    expect(isFandom('https://notfandom.com/fandom.com')).toBe(false);
  });

  it('sends no request to Fandom', async () => {
    await expect(new FandomClient().fetchParse('Page')).rejects.toThrow('forbid');
    await expect(new FandomClient().queryRevisions(['Page'])).rejects.toThrow('forbid');
  });
});

describe('inventory', () => {
  it('reads the first link of each entry of the table', () => {
    expect(listedCharacters(chapter('[[Ann|Annie]] (with [[Bob]])', 'nobody', '[[Cid]]')))
      .toEqual(['Ann', 'Cid']);
    expect(listedCharacters('*[[Ann]]')).toEqual([]);
  });

  it('counts chapters through redirects, the prologue left out', async () => {
    const dump = await read([
      { title: 'Ann', id: 1, text: character('Ann') },
      { title: 'Annie', id: 2, text: '#REDIRECT [[Ann]]', redirect: 'Ann' },
      { title: 'Chapter 0', id: 3, text: chapter('[[Ann]]') },
      { title: 'Chapter 12', id: 4, text: chapter('[[Annie]]', '[[Ann]]') },
      { title: 'Chapter 7', id: 5, text: chapter('[[Ann]]') },
    ]);
    expect(chaptersByCharacter(dump).get('Ann')).toEqual([7, 12]);
  });

  it('takes a subpage with the infobox of its parent for no character', async () => {
    const dump = await read([
      { title: 'Nami/Gallery', id: 1, text: '{{Nami Tabs Top}}' },
      { title: 'Template:Nami Tabs Top', id: 2, ns: 10, text: character('Nami') },
      { title: 'Doc/Lilith', id: 3, text: '{{Doc/Lilith Tabs Top}}' },
      { title: 'Template:Doc/Lilith Tabs Top', id: 4, ns: 10, text: character('Lilith') },
    ]);
    expect(inventory(dump, { pages: [] }).characters.map((c) => c.page)).toEqual(['Doc/Lilith']);
  });

  it('ranks what we miss, and leaves out what we have under another title', async () => {
    const dump = await read([
      { title: 'Rare', id: 1, text: character('Rare') },
      {
        title: 'Often',
        id: 2,
        text: character('Often', "{{Qref|chap=9|Often's name is revealed.}}"),
      },
      { title: 'Renamed', id: 3, text: character('Renamed') },
      { title: 'Song', id: 4, text: '{{Song Box\n| a = b\n}}' },
      { title: 'Chapter 8', id: 5, text: chapter('[[Often]]') },
      { title: 'Chapter 9', id: 6, text: chapter('[[Often]]', '[[Rare]]') },
    ]);
    const found = inventory(dump, {
      pages: [{ entityId: 'character:former', page: 'Former', pageId: 3, redirects: [] }],
    });
    expect(found.characters).toEqual([
      {
        page: 'Often',
        chapters: 2,
        first: 8,
        last: 9,
        name: { by: 'named', source: 'manga-chapter:9' },
      },
      { page: 'Rare', chapters: 1, first: 9, last: 9, name: null },
    ]);
    expect(found.kinds.find((k) => k.kind === 'character')).toEqual({
      kind: 'character',
      pages: 3,
      missing: 2,
    });
    expect(found.unread).toEqual([{ box: 'song box', pages: 1 }]);
    expect(renderInventory(found)).toContain('| Rare | 1 | 9 | to date |');
  });
});
