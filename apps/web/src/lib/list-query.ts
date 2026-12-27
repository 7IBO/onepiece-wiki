/**
 * The filters of a section's list, read from its address: one value per
 * facet (`?status=alive`), a name filter (`?q=`) and the page (`?page=2`).
 * The address carries filters, never the reader's position.
 */
import type { EntityListItem, FacetView } from '../../server/views';

export const PAGE_SIZE = 100;

export type ListQuery = {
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
  return {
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
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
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
    return needle === '' || fold(item.name).includes(needle);
  });
}

/** The address of the same list with one facet changed (null clears it); the page goes back to 1. */
export function listHref(
  base: string,
  query: ListQuery,
  change: { readonly facet?: string; readonly value?: string | null; readonly page?: number; },
): string {
  const params = new URLSearchParams();
  const facets: Record<string, string> = { ...query.facets };
  if (change.facet !== undefined) {
    if (change.value === null || change.value === undefined) delete facets[change.facet];
    else facets[change.facet] = change.value;
  }
  for (const [facet, value] of Object.entries(facets)) params.set(facet, value);
  if (query.name !== '') params.set('q', query.name);
  const page = change.page ?? (change.facet === undefined ? query.page : 1);
  if (page > 1) params.set('page', String(page));
  const text = params.toString();
  return text === '' ? base : `${base}?${text}`;
}
