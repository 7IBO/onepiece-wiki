/**
 * Canon-scope search param (`?scope=`) — one validation shared by the
 * canonical routes AND the legacy redirect routes so the param
 * survives 301s and client navigations identically everywhere.
 */
export type ScopeSearch = { readonly scope?: string; };

export const SCOPE_PATTERN = /^[a-z][a-z0-9_]*$/;

/** Route `validateSearch`: keep a well-formed `scope`, drop the rest. */
export function validateScopeSearch(search: Record<string, unknown>): ScopeSearch {
  const scope = search['scope'];
  return typeof scope === 'string' && SCOPE_PATTERN.test(scope) ? { scope } : {};
}

/** A page's address; a redirect and the tabs keep the canon scope the reader asked for. */
export function pathOf(
  view: { readonly urlSegment: string; readonly slug: string; },
  section: string,
  scope: string | null = null,
): string {
  const path = section === ''
    ? `/${view.urlSegment}/${view.slug}`
    : `/${view.urlSegment}/${view.slug}/${section}`;
  return scope === null ? path : `${path}?scope=${encodeURIComponent(scope)}`;
}
