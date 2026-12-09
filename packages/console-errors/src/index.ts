/**
 * @onepiece-wiki/console-errors sends the wiki's errors to the console
 * of Thibault's apps (`POST https://console.7ibo.dev/api/ingest/errors`,
 * one token per app, the common format of 7IBO/console `src/lib/ingest.ts`,
 * as Koleko sends it). Shared by `apps/web` and `apps/dashboard`.
 *
 * Nothing that may name a visitor leaves: no address, no cookie, no IP;
 * the message and the stack are scrubbed of e-mails, query strings, long
 * tokens, long runs of digits and quoted values. Without
 * `CONSOLE_INGEST_TOKEN` nothing leaves at all, so a local run or a preview
 * without the variable sends nothing. See /docs/MONITORING.md.
 */
import { z } from 'zod';

export const CONSOLE_ERRORS_URL = 'https://console.7ibo.dev/api/ingest/errors';

/** The console's rule: 2.5 seconds, no retry, a given error once a minute. */
const TIMEOUT_MS = 2_500;
const ONCE_PER_MS = 60_000;
/** Errors remembered for that minute, the oldest forgotten first. */
const REMEMBERED = 200;
const MAX_FRAMES = 30;
/** The console's own cuts, made here so a body stays under its 16 KB. */
const MAX_NAME = 200;
const MAX_MESSAGE = 1_000;
const MAX_STACK = 8_000;
const MAX_ROUTE = 300;

export type ErrorSource = 'server' | 'client';

/** Where an error happened: never the full address, only its path. */
export type ErrorPlace = {
  readonly source: ErrorSource;
  /** A path or a server function's name, scrubbed before it leaves. */
  readonly route: string;
  readonly method: string;
  /** What kind of handler threw: `page`, `server-fn`, `api`, `render`. */
  readonly routeType: string;
};

export type ErrorReport = {
  readonly source: ErrorSource;
  readonly name: string;
  readonly message: string;
  readonly stack: string | null;
  readonly route: string;
  readonly method: string;
  readonly version: string | null;
  readonly environment: string;
  readonly at: string;
  readonly routeType: string;
};

type Env = Readonly<Record<string, string | undefined>>;

/**
 * What survives of a text that should name no one: an e-mail, an
 * address's path and query, a long token, a run of 6 digits or more and a
 * quoted value are taken out.
 */
export function scrub(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
    .replace(/(https?:\/\/[^\s/?#"'`]+)[^\s"'`]*/g, '$1')
    .replace(/[A-Za-z0-9_-]{32,}/g, '[…]')
    .replace(/\d{6,}/g, '<n>')
    .replace(/"[^"\n]{0,200}"|«[^»\n]{0,200}»/g, '<str>')
    // An apostrophe inside a word (it's) opens no quote.
    .replace(/(?<![A-Za-z])'[^'\n]{0,200}'(?![A-Za-z])/g, '<str>');
}

/** A route without its query string or fragment, scrubbed and cut. */
export function routeOf(path: string): string {
  const bare = path.split(/[?#]/, 1)[0] ?? '';
  return scrub(bare).slice(0, MAX_ROUTE);
}

function nameOf(error: unknown): string {
  if (error instanceof Error && error.name !== '') return error.name;
  return 'Error';
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Non-error value thrown';
}

/** The stack's frames alone: its first line repeats the message. */
function framesOf(stack: string | undefined): string | null {
  const frames = (stack ?? '')
    .split('\n')
    .filter((line) => /^\s+at /.test(line) || /^[^\s@]*@\S+:\d+/.test(line))
    .slice(0, MAX_FRAMES);
  // A browser frame keeps its script's path (`/assets/…`), which names no
  // one; any other address loses its path in `scrub`.
  const kept = frames.join('\n').replace(
    /https?:\/\/[^\s/]+(\/assets\/[^\s?#):]+)(?:\?[^\s:)]*)?/g,
    '$1',
  );
  return frames.length > 0 ? scrub(kept).slice(0, MAX_STACK) : null;
}

/** The body the console reads, in its common format. */
export function errorReport(
  error: unknown,
  place: ErrorPlace,
  env: Env,
  at: Date = new Date(),
): ErrorReport {
  return {
    source: place.source,
    name: scrub(nameOf(error)).slice(0, MAX_NAME),
    message: scrub(messageOf(error)).slice(0, MAX_MESSAGE),
    stack: framesOf(error instanceof Error ? error.stack : undefined),
    route: routeOf(place.route),
    method: place.method.toUpperCase().slice(0, 10),
    version: env['VERCEL_GIT_COMMIT_SHA'] ?? null,
    environment: env['VERCEL_ENV'] ?? 'local',
    at: at.toISOString(),
    routeType: place.routeType,
  };
}

/** Remembers which errors left in the last minute, per process. */
export class OncePerMinute {
  readonly #sentAt = new Map<string, number>();

  /** False when the same key left less than a minute ago. */
  first(key: string, now: number): boolean {
    const last = this.#sentAt.get(key);
    if (last !== undefined && now - last < ONCE_PER_MS) return false;
    this.#sentAt.delete(key);
    this.#sentAt.set(key, now);
    if (this.#sentAt.size > REMEMBERED) {
      const oldest = this.#sentAt.keys().next().value;
      if (oldest !== undefined) this.#sentAt.delete(oldest);
    }
    return true;
  }
}

const sharedLimiter = new OncePerMinute();

/**
 * A fixed number of reports a minute, per process. The browser relay is
 * public, so a caller varying a word would pass `OncePerMinute`; this cap
 * keeps client reports well under the console's 60 a minute per app, so
 * the server's own errors always find room.
 */
export class PerMinuteBudget {
  readonly #limit: number;
  #windowStart = 0;
  #used = 0;

  constructor(limit: number) {
    this.#limit = limit;
  }

  /** False once the minute's budget is spent. */
  take(now: number): boolean {
    if (now - this.#windowStart >= ONCE_PER_MS) {
      this.#windowStart = now;
      this.#used = 0;
    }
    if (this.#used >= this.#limit) return false;
    this.#used += 1;
    return true;
  }
}

/** A given error's key for the minute: its text without what varies. */
function keyOf(report: ErrorReport): string {
  const shape = (text: string): string => text.replace(/\d+/g, '<n>');
  return [report.source, shape(report.route), report.name, shape(report.message)].join('\n');
}

/** Errors already sent by this process, so a second layer skips them. */
const reported = new WeakSet<object>();

export type ReportOptions = {
  readonly env?: Env;
  readonly send?: typeof fetch;
  readonly limiter?: OncePerMinute;
  readonly now?: () => Date;
};

/**
 * Sends one error to the console, and never throws: an error that fails
 * to leave is logged, and stays in the platform's logs as before.
 * Resolves to whether a report was posted.
 */
export async function reportToConsole(
  error: unknown,
  place: ErrorPlace,
  options: ReportOptions = {},
): Promise<boolean> {
  const env = options.env ?? process.env;
  const token = env['CONSOLE_INGEST_TOKEN']?.trim();
  if (token === undefined || token === '') return false;
  if (typeof error === 'object' && error !== null) {
    if (reported.has(error)) return false;
    reported.add(error);
  }
  const now = (options.now ?? (() => new Date()))();
  const report = errorReport(error, place, env, now);
  const limiter = options.limiter ?? sharedLimiter;
  if (!limiter.first(keyOf(report), now.getTime())) return false;
  const send = options.send ?? fetch;
  try {
    const res = await send(CONSOLE_ERRORS_URL, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(report),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) process.stderr.write(`[console-errors] refused ${res.status}\n`);
    return res.ok;
  } catch (failure) {
    const why = failure instanceof Error ? failure.name : 'unknown';
    process.stderr.write(`[console-errors] not sent: ${why}\n`);
    return false;
  }
}

/**
 * What a browser may post to the site's relay (`/api/client-error`): a
 * browser holds no token, so the server checks this shape, scrubs it and
 * sends it on under its own token, with the same once-a-minute rule.
 */
export const clientErrorSchema = z
  .object({
    name: z.string().max(MAX_NAME),
    message: z.string().max(4_000),
    stack: z.string().max(16_000).nullable(),
    route: z.string().max(2_000),
  })
  .strict();

export type ClientError = z.infer<typeof clientErrorSchema>;

/** Rebuilds a client report as an Error the server can send on. */
export function clientErrorAsError(input: ClientError): Error {
  const error = new Error(input.message);
  error.name = input.name === '' ? 'Error' : input.name;
  if (input.stack === null) delete error.stack;
  else error.stack = input.stack;
  return error;
}
