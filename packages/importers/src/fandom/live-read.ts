/**
 * Fandom's terms (14/10/2025) forbid any robot on its site or its API
 * without written permission (ADR-150), so no request leaves by default.
 */
export class LiveReadRefused extends Error {
  constructor() {
    super(
      "Fandom's terms forbid reading its site or API by program. Read the official copy "
        + 'instead: bun run fandom:dump (docs/FANDOM_SYNC.md)',
    );
  }
}

/** What a client answers with when nothing else was given to it. */
export const refuseLiveRead =
  (() => Promise.reject(new LiveReadRefused())) as unknown as typeof fetch;

/** For a command that takes a refused page for one that failed, and would
 *  end green having read nothing. */
export function stopLiveRead(): void {
  process.stderr.write(`${new LiveReadRefused().message}\n`);
  process.exit(1);
}

/** Fandom's hosts, for a script that opens the addresses it is given. */
export function isFandom(url: string): boolean {
  return /(?:^|\.)(?:fandom\.com|wikia\.com|wikia\.org)$/i.test(new URL(url).hostname);
}
