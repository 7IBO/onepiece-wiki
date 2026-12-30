/**
 * The filters of a section's list, read from its address: one value per
 * facet (`?status=alive`), a name filter (`?q=`), an order (`?sort=name`)
 * and the page (`?page=2`).
 * The address carries filters, never the reader's position.
 */
import type { EntityListItem, FacetView } from '../../server/views';

export const PAGE_SIZE = 100;

/** The orders a list of pages can take; numbered works keep their own. */
export const SORTS = ['presence', 'arrival', 'name'] as const;
export type Sort = (typeof SORTS)[number];
const RANKED_MIN = 12;

export type ListQuery = {
  /** Null while the reader has not chosen: the first of `sortsOf` applies. */
  readonly sort: Sort | null;
  readonly facets: Readonly<Record<string, string>>;
  readonly name: string;
  readonly page: number;
};

type Search = Readonly<Record<string, string | string[] | undefined>>;

function single(value: string | string[] | undefined): string | null {
  return typeof value === 'string' ? value : null;
}

export function readListQuery(search: Search, facets: readonly FacetView[]): ListQuery {
  const chosen: Record<string, string> = {};
  for (const facet of facets) {
    const value = single(search[facet.id]);
    if (value !== null && facet.options.some((option) => option.value === value)) {
      chosen[facet.id] = value;
    }
  }
  const page = Number(single(search['page']) ?? '1');
  const sort = single(search['sort']);
  return {
    sort: SORTS.find((known) => known === sort) ?? null,
    facets: chosen,
    name: (single(search['q']) ?? '').trim().slice(0, 80),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Whether the reader narrowed the list: by a name or a facet. */
export function isFiltered(query: ListQuery): boolean {
  return query.name !== '' || Object.keys(query.facets).length > 0;
}

function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').replaceAll('’', "'")
    .toLocaleLowerCase();
}

export function applyListQuery(
  items: readonly EntityListItem[],
  query: ListQuery,
): readonly EntityListItem[] {
  const needle = fold(query.name);
  return items.filter((item) => {
    for (const [facet, value] of Object.entries(query.facets)) {
      if (item.facets[facet] !== value) return false;
    }
    return needle === '' || [item.name, item.english].some((name) => fold(name).includes(needle));
  });
}

/**
 * The orders this list offers. The most present comes first for a reader
 * with a position; without one, only the order of arrival says nothing of
 * who will matter. A type with neither stays in the order it came.
 */
export function sortsOf(items: readonly EntityListItem[]): readonly Sort[] {
  if (items.some((item) => item.ordinal !== null)) return [];
  const share = (has: (item: EntityListItem) => boolean): number =>
    items.filter(has).length / items.length;
  if (items.length < 2 || share((item) => item.arrival !== null) < 1 / 2) return [];
  // From a quarter: most of a cast is seen once, and appearances are still
  // counted for part of it only. A short list says too little to be ranked.
  return items.length >= RANKED_MIN && share((item) => item.presence > 0) >= 1 / 4
    ? SORTS
    : ['arrival', 'name'];
}

export function sortItems(
  items: readonly EntityListItem[],
  sort: Sort,
): readonly EntityListItem[] {
  if (sort === 'name') return items;
  // The items come sorted by name, and the sort is stable.
  return items.toSorted((a, b) =>
    (sort === 'presence' ? b.presence - a.presence : 0)
    || (a.arrival ?? Infinity) - (b.arrival ?? Infinity)
    || 0
  );
}

/** The address of the same list with one facet changed (null clears it); the page goes back to 1. */
export function listHref(
  base: string,
  query: ListQuery,
  change: {
    readonly facet?: string;
    readonly value?: string | null;
    readonly page?: number;
    readonly sort?: Sort;
  },
): string {
  const params = new URLSearchParams();
  const facets: Record<string, string> = { ...query.facets };
  if (change.facet !== undefined) {
    if (change.value === null || change.value === undefined) delete facets[change.facet];
    else facets[change.facet] = change.value;
  }
  for (const [facet, value] of Object.entries(facets)) params.set(facet, value);
  if (query.name !== '') params.set('q', query.name);
  const sort = change.sort ?? query.sort;
  if (sort !== null) params.set('sort', sort);
  const narrowed = change.facet !== undefined || change.sort !== undefined;
  const page = change.page ?? (narrowed ? 1 : query.page);
  if (page > 1) params.set('page', String(page));
  const text = params.toString();
  return text === '' ? base : `${base}?${text}`;
}
