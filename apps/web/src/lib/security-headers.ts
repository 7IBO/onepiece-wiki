/**
 * The security headers of every response, set in `next.config.ts`.
 * Nothing here limits scripts: Next inlines its own, and a policy that
 * blocks them would leave the pages without their controls. HSTS comes
 * from Vercel. The dashboard sends the same list
 * (`apps/dashboard/server/security-headers.ts`).
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
};
