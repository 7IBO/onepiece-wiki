/**
 * A location of the copy, held back until the story names it.
 *
 * Its box dates the place at its first drawing: Pangaea Castle at chapter
 * 142, named at 906. So the chapter, the kind of place and what contains it
 * come from a table written by hand (`data/import/location-names.json`).
 * The page gives the Japanese name and the sea.
 */
import { z } from 'zod';
import { slugify } from '../slug.ts';
import { paramReader, readJapaneseName } from './box.ts';
import type { ParsedPage } from './client.ts';
import { Chapter, type DatedEmit } from './dated-character.ts';
import { ISLAND_INFOBOX_NAMES, LOCATION_SCHEMA_VERSION, parseRegion } from './island.ts';
import { findTemplate } from './wikitext.ts';

export const LocationNames = z.object({
  locations: z.array(z.object({
    /** The page's title in the wiki, which is also the name. */
    page: z.string().min(1),
    since: Chapter,
    /** What that chapter shows, in our words. */
    why: z.string().min(1),
    /** A value of the `location-subtypes` vocabulary. */
    kind: z.string().min(1),
    /** The place that contains it. The link carries no chapter: it shows as
     *  soon as both pages are open, so a containment told later stays out. */
    within: z.string().regex(/^location:[a-z0-9-]+$/).optional(),
  })),
});
export type DatedLocation = z.infer<typeof LocationNames>['locations'][number];

export function mapDatedLocation(page: ParsedPage, row: DatedLocation): DatedEmit | null {
  const box = findTemplate(page.wikitext, ...ISLAND_INFOBOX_NAMES);
  if (box === null) return null;
  const get = paramReader(box.named);
  const slug = slugify(row.page);
  const key = `location.${slug}.name`;
  const region = parseRegion(get('region') ?? '');
  const { ja, jaLatn } = readJapaneseName(get);
  return {
    entity: {
      id: `location:${slug}`,
      type: 'location',
      schema_version: LOCATION_SCHEMA_VERSION,
      slug,
      canonical_name_key: key,
      properties: {
        name: [{ value_key: key, since: row.since }],
        location_subtype: { value: row.kind },
        ...(region === null ? {} : { region: { value: region } }),
      },
      relations: row.within === undefined
        ? []
        : [{ type: 'part-of-location', target: row.within }],
    },
    translations: {
      en: { [key]: row.page },
      ...(ja === null ? {} : { ja: { [key]: ja } }),
      ...(jaLatn === null ? {} : { 'ja-latn': { [key]: jaLatn } }),
    },
    warnings: [],
  };
}
