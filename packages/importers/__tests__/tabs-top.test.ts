import { describe, expect, it } from 'bun:test';
import { mapCharacter } from '../src/fandom/character.ts';
import { FandomClient } from '../src/fandom/client.ts';
import { fetchWithInfobox, tabsTopTemplate } from '../src/fandom/tabs-top.ts';

const PAGES: Record<string, string> = {
  'Nico Robin':
    "{{Nico Robin Tabs Top}}\n'''Nico Robin'''{{Qref|name=bounties|chap=435|ep=320|Bounties.}}",
  'Template:Nico Robin Tabs Top': '{{#ifeq: {{SUBPAGENAME}} | Gallery | <!-- hide infobox --> |\n'
    + '{{Char Box\n| ename = Nico Robin\n| first = [[Chapter 114]]{{Qref|chap=114|ep=67|Debut.}}\n'
    + '| bounty = {{B}}80,000,000{{Qref|name=bounties}}\n}}\n}}<!-- END #ifeq -->',
  Kuro: '{{Char Box\n| ename = Kuro\n}}',
};

const asked: string[] = [];
const client = new FandomClient({
  minDelayMs: 0,
  fetchImpl: ((url: string | URL | Request) => {
    const title = new URL(String(url)).searchParams.get('page') ?? '';
    asked.push(title);
    const parse = { title, pageid: 7, revid: 42, wikitext: PAGES[title] };
    return Promise.resolve(new Response(JSON.stringify({ parse }), { status: 200 }));
  }) as typeof fetch,
});

describe('a page whose infobox is in its « Tabs Top » template', () => {
  it('names the template, only when the page has one', () => {
    expect(tabsTopTemplate(PAGES['Nico Robin']!)).toBe('Template:Nico Robin Tabs Top');
    expect(tabsTopTemplate(PAGES['Kuro']!)).toBeNull();
  });

  it('maps the box, with the references only the article defines', async () => {
    const page = await fetchWithInfobox(client, 'Nico Robin');
    expect(page).toMatchObject({ title: 'Nico Robin', revId: 42 });
    expect(mapCharacter(page)?.entity.properties['bounty']).toEqual([
      { value: 80_000_000, since: 'manga-chapter:435' },
    ]);
  });

  it('asks for nothing more when the box is on the page', async () => {
    asked.length = 0;
    await fetchWithInfobox(client, 'Kuro');
    expect(asked).toEqual(['Kuro']);
  });
});
