/**
 * The dashboard's address, in one place. `NEXT_PUBLIC_DASHBOARD_URL`
 * overrides it at build time; by default it is the production dashboard.
 */
const envUrl = process.env['NEXT_PUBLIC_DASHBOARD_URL'];

export const DASHBOARD_URL: string = typeof envUrl === 'string' && envUrl !== ''
  ? envUrl.replace(/\/$/, '')
  : 'https://dashboard.onepiece.wiki';

/** The dashboard's edit form for an entity. */
export function dashboardEntityUrl(type: string, slug: string): string {
  return `${DASHBOARD_URL}/types/${type}/${slug}`;
}
