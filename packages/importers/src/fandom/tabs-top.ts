/**
 * The main characters keep their infobox off their page: « Nico Robin »
 * opens on `{{Nico Robin Tabs Top}}`, and the Char Box is in that
 * template. Read alone, their pages look boxless, so the characters a
 * reader meets first were the ones the importer could not map.
 */
import type { FandomClient, ParsedPage } from './client.ts';

/** The line that hides the box on the Gallery subpage, and nests it. */
const HIDDEN_ON_GALLERY = /^\{\{#ifeq:.*$/m;

/** The title of the template that holds a page's infobox, if any. */
export function tabsTopTemplate(wikitext: string): string | null {
  const name = /\{\{\s*([^{}|]+ Tabs Top)\s*\}\}/.exec(wikitext)?.[1];
  return name === undefined ? null : `Template:${name.trim()}`;
}

/** The article a « Tabs Top » template belongs to, from its title. */
export function tabsTopArticle(templateTitle: string): string | null {
  return /^Template:(.+) Tabs Top$/.exec(templateTitle)?.[1] ?? null;
}

/** The template's text before the article's own: the box cites
 *  references by name that only the article defines. */
export function joinTabsTop(template: string, article: string): string {
  return `${template.replace(HIDDEN_ON_GALLERY, '')}\n${article}`;
}

/** Fetch a page with its infobox, joining the « Tabs Top » template when
 *  it has one. The page keeps its title, id and revision. */
export async function fetchWithInfobox(client: FandomClient, title: string): Promise<ParsedPage> {
  const page = await client.fetchParse(title);
  const template = tabsTopTemplate(page.wikitext);
  if (template === null) return page;
  const { wikitext } = await client.fetchParse(template);
  return { ...page, wikitext: joinTabsTop(wikitext, page.wikitext) };
}
