/**
 * What an image must say before it goes online (ADR-107, ADR-152): who
 * holds its rights, where it was taken, and a licence that is not the
 * staging one. Kept apart from the schema: the dashboard saves an image
 * before its rights are known, `main` does not take it.
 */
const STAGING_LICENSE = 'unverified-external';

function textOf(data: unknown, property: string): string {
  const properties = (data as { properties?: Record<string, unknown>; } | null)?.properties;
  const raw = properties?.[property];
  const value = (Array.isArray(raw) ? raw.at(-1) : raw) as { value?: unknown; } | undefined;
  return typeof value?.value === 'string' ? value.value.trim() : '';
}

/** The page links to it, so nothing but a web page passes. */
function isWebAddress(value: string): boolean {
  return URL.canParse(value) && /^https?:$/.test(new URL(value).protocol);
}

/** One line per fault; none for an image that may go online. */
export function imageFaults(id: string, data: unknown): readonly string[] {
  const faults: string[] = [];
  if (textOf(data, 'rights_holder') === '') faults.push(`${id}: no rights_holder`);
  if (!isWebAddress(textOf(data, 'source_url'))) faults.push(`${id}: no source_url`);
  if (textOf(data, 'license') === STAGING_LICENSE) faults.push(`${id}: ${STAGING_LICENSE}`);
  return faults;
}
