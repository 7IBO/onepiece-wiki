/**
 * The links between the neighbours of a page, for the map of its
 * Relations tab: gated like every other link (`isEdgeVisible`, on both
 * ends), since « these two are family » is a fact of its own.
 */
// Namespace import: see the note in `views.ts`.
import * as db from './db.ts';
import { isEdgeVisible, isEntityIdVisible } from './entry.ts';
import type { ProgressCursor } from './progress.ts';
import type { Locale } from './views.ts';

export type NeighbourEdge = {
  readonly from: string;
  readonly to: string;
  readonly label: string;
};

export function linksAmong(
  ids: readonly string[],
  locale: Locale,
  cursor: ProgressCursor,
): readonly NeighbourEdge[] {
  if (ids.length < 2) return [];
  return db.listLinksAmong(ids)
    .filter((edge) =>
      isEdgeVisible(edge, cursor) && isEntityIdVisible(edge.source_entity_id, cursor)
    )
    .map((edge) => ({
      from: edge.source_entity_id,
      to: edge.target_entity_id,
      label: edge.label?.[locale] ?? edge.label?.['en'] ?? edge.relation_type,
    }));
}
