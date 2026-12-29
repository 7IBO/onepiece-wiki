/**
 * An organization of the copy, held back until the story names it.
 *
 * Its box dates the group at the first drawing of one member: the Vinsmoke
 * Family at chapter 43, for Sanji. So the chapter, the kind of group and
 * the body it answers to come from a table written by hand
 * (`data/import/organization-names.json`). The page gives only the Japanese
 * name.
 */
import { z } from 'zod';
import { slugify } from '../slug.ts';
import { paramReader, readJapaneseName } from './box.ts';
import type { ParsedPage } from './client.ts';
import { Chapter, type DatedEmit } from './dated-character.ts';
import { ORGANIZATION_INFOBOX_NAMES, ORGANIZATION_SCHEMA_VERSION } from './organization.ts';
import { findTemplate } from './wikitext.ts';

export const OrganizationNames = z.object({
  organizations: z.array(z.object({
    /** The page's title in the wiki. */
    page: z.string().min(1),
    /** In the order told. The first opens the page and gives its address,
     *  the last is the name the page goes by. */
    names: z.array(z.object({
      text: z.string().min(1),
      since: Chapter,
      /** What that chapter shows, in our words. */
      why: z.string().min(1),
    })).min(1),
    /** A value of the `org-types` vocabulary. */
    kind: z.string().min(1),
    /** The body it answers to, from the chapter that says so. */
    under: z.object({
      target: z.string().regex(/^(crew|organization):[a-z0-9-]+$/),
      since: Chapter,
    }).optional(),
  })),
});
/** Some groups, as the Seven Warlords, have the box of no type. */
const BOXES = [...ORGANIZATION_INFOBOX_NAMES, 'Simple Box'];

export type DatedOrganization = z.infer<typeof OrganizationNames>['organizations'][number];

export function mapDatedOrganization(page: ParsedPage, row: DatedOrganization): DatedEmit | null {
  const box = findTemplate(page.wikitext, ...BOXES);
  if (box === null) return null;
  const slug = slugify(row.names[0]!.text);
  const main = row.names.at(-1)!;
  const common = `organization.${slug}.name.common`;
  const en: Record<string, string> = {};
  const name = row.names.map((entry) => {
    const key = entry === main ? common : `organization.${slug}.name.${slugify(entry.text)}`;
    en[key] = entry.text;
    return {
      value_key: key,
      name_type: entry === main ? 'common' : 'alias',
      since: entry.since,
    };
  });
  // The page's Japanese name is that of its title: kept for that name only.
  const { ja, jaLatn } = main.text === page.title
    ? readJapaneseName(paramReader(box.named))
    : { ja: null, jaLatn: null };
  return {
    entity: {
      id: `organization:${slug}`,
      type: 'organization',
      schema_version: ORGANIZATION_SCHEMA_VERSION,
      slug,
      canonical_name_key: common,
      properties: { name, organization_type: { value: row.kind } },
      relations: row.under === undefined ? [] : [{
        type: 'subordinate-to',
        target: row.under.target,
        qualifiers: { since: row.under.since },
      }],
    },
    translations: {
      en,
      ...(ja === null ? {} : { ja: { [common]: ja } }),
      ...(jaLatn === null ? {} : { 'ja-latn': { [common]: jaLatn } }),
    },
    warnings: [],
  };
}
