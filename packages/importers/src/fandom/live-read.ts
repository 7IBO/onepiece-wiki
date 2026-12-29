/**
 * Fandom's terms (14/10/2025) forbid any robot on its site or its API
 * without written permission (ADR-150), so no request leaves by default.
 */
export const refuseLiveRead = (() =>
  Promise.reject(
    new Error(
      "Fandom's terms forbid reading its site or API by program. Read the official copy "
        + 'instead: bun run fandom:dump (docs/FANDOM_SYNC.md)',
    ),
  )) as unknown as typeof fetch;
