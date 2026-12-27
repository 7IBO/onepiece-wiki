const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

/**
 * Whether an address segment can be a type or an entity slug at all.
 * Pages check it first, so `/favicon.ico` or `/wp-login.php` answer the
 * site's 404 without reaching the database.
 */
export function isSlug(value: string): boolean {
  return SLUG_PATTERN.test(value);
}
