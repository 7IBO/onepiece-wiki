/**
 * The security headers of the pages and the API, set by the route rule of
 * `vite.config.ts`. The public site sends the same list
 * (`apps/web/src/lib/security-headers.ts`), which says why it stops
 * short of limiting scripts; its test compares the two.
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
};
