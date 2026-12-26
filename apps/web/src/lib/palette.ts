/**
 * What the search palette receives from `/api/search`: the hits of the
 * same search as the search page, already gated at the reader's
 * position on the server, reduced to what a row shows.
 */
import type { SearchResultView, SearchView } from '../../server/search';

export type PaletteHit = {
  readonly id: string;
  readonly href: string;
  readonly name: string;
  readonly type: string;
  readonly typeLabel: string;
  readonly secondary: string | null;
  /** The alias or title that matched, when it is not the name shown. */
  readonly matched: string | null;
};

export type PaletteAnswer = {
  readonly query: string;
  readonly hits: readonly PaletteHit[];
  readonly approximate: boolean;
};

/** Rows the palette shows; the search page holds the rest. */
export const PALETTE_LIMIT = 12;

export function toPaletteHit(result: SearchResultView): PaletteHit {
  return {
    id: result.id,
    href: `/${result.urlSegment}/${result.slug}`,
    name: result.name,
    type: result.type,
    typeLabel: result.typeLabel,
    secondary: result.secondary,
    matched: result.matched,
  };
}

export function toPaletteAnswer(view: SearchView): PaletteAnswer {
  return {
    query: view.query,
    hits: view.results.slice(0, PALETTE_LIMIT).map(toPaletteHit),
    approximate: view.approximate,
  };
}

export type PaletteGroup = { readonly label: string; readonly hits: readonly PaletteHit[]; };

/**
 * Hits grouped by type, in the order the ranking first meets each type,
 * so the best hit heads the first group. It counts only what it was
 * given: the gate already ran on the server, and a count of anything
 * more would say what is being withheld.
 */
export function groupHits(hits: readonly PaletteHit[]): readonly PaletteGroup[] {
  const groups = new Map<string, { label: string; hits: PaletteHit[]; }>();
  for (const hit of hits) {
    const bucket = groups.get(hit.type);
    if (bucket === undefined) groups.set(hit.type, { label: hit.typeLabel, hits: [hit] });
    else bucket.hits.push(hit);
  }
  return [...groups.values()];
}
