/**
 * Sends the wiki's errors to the console of Thibault's apps
 * (`POST https://console.7ibo.dev/api/ingest/errors`, the common format of
 * 7IBO/console `src/lib/ingest.ts`). Shared by `apps/web` and `apps/dashboard`.
 *
 * Nothing that may name a visitor leaves: no address, cookie or IP, and the
 * message and stack are scrubbed of e-mails, query strings, long tokens,
 * long digit runs and quoted values. In production Vercel signs the send
 * (`consoleToken`); a preview or local run sends nothing unless
 * `CONSOLE_INGEST_TOKEN` is set. Each send leaves after the answer
 * (`waitUntil`). See /docs/MONITORING.md.
 */
import { waitUntil } from '@vercel/functions';
import { exchangeVercelOidcToken, getContext, getVercelOidcToken } from '@vercel/oidc';
import { z } from 'zod';

export const CONSOLE_ERRORS_URL = 'https://console.7ibo.dev/api/ingest/errors';
export const CONSOLE_PING_URL = 'https://console.7ibo.dev/api/ingest/ping';
/** The audience the console checks on a token Vercel signed for it. */
export const CONSOLE_AUDIENCE = 'https://console.7ibo.dev';

/** The console's rule: 2.5 seconds, no retry, a given error once a minute. */
const TIMEOUT_MS = 2_500;
const ONCE_PER_MS = 60_000;
/**
 * Vercel's exchange for a signed token takes at most this part of the 2.5
 * seconds: a cold function needed more than one second in production.
 */
const SIGN_TIMEOUT_MS = 2_000;
/** A failed ping is tried again an hour later, not a day. */
const PING_RETRY_MS = 60 * 60 * 1_000;
/** A sign of life at the first request, then once a day. */
const PING_EVERY_MS = 24 * 60 * 60 * 1_000;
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

/** What is left of the 2.5 seconds once the token is known. */
function remaining(startedAt: number): number {
  // Node's AbortSignal.timeout takes whole milliseconds only.
  return Math.max(1, Math.floor(TIMEOUT_MS - (performance.now() - startedAt)));
}

/** Asks Vercel for a token signed for the console's audience. */
export type Signer = () => Promise<string>;

/** The OIDC token Vercel put on the last request this process served. */
let requestToken: string | null = null;

/**
 * Keeps the `x-vercel-oidc-token` header of a request. Under the Bun
 * runtime Vercel gives no request context, so `@vercel/oidc` cannot find
 * the header on its own; the app hands it over on each request.
 */
export function rememberOidcToken(headers: Headers): void {
  const token = headers.get('x-vercel-oidc-token');
  if (token !== null && token !== '') requestToken = token;
}

const signWithVercel: Signer = () => {
  const own = getContext().headers?.['x-vercel-oidc-token'] ?? process.env['VERCEL_OIDC_TOKEN'];
  if ((own === undefined || own === '') && requestToken !== null) {
    return exchangeVercelOidcToken({ token: requestToken, audience: CONSOLE_AUDIENCE });
  }
  return getVercelOidcToken({ audience: CONSOLE_AUDIENCE });
};

/**
 * A failure's message on one log line, capped, with anything shaped like
 * a JWT masked: off Vercel the CLI's answer can land in it.
 */
function oneLine(message: string): string {
  return message.replace(/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, '[jwt]').replace(/\s+/g, ' ').slice(0, 300);
}

function late(ms: number): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error('timeout')), ms).unref?.();
  });
}

/**
 * The Bearer the console accepts from this process. In Vercel's
 * production, Vercel's signature for the console (the console lists both
 * projects of the wiki under `vercel`, 7IBO/console `src/lib/apps.ts`);
 * a preview's signature is refused there, so a preview signs nothing. If
 * the signature fails, or off production, the hand-set
 * `CONSOLE_INGEST_TOKEN`; with neither, null and nothing leaves.
 */
export async function consoleToken(
  env: Env,
  sign: Signer = signWithVercel,
): Promise<string | null> {
  if (env['VERCEL_ENV'] === 'production') {
    try {
      const signed = await Promise.race([sign(), late(SIGN_TIMEOUT_MS)]);
      if (signed !== '') return signed;
    } catch (failure) {
      const why = failure instanceof Error
        ? `${failure.name} ${oneLine(failure.message)}`
        : 'unknown';
      process.stderr.write(`[console-errors] no signature: ${why}\n`);
    }
  }
  const token = env['CONSOLE_INGEST_TOKEN']?.trim();
  return token === undefined || token === '' ? null : token;
}

/**
 * Hands a send to the platform so it leaves after the answer: on Vercel a
 * function is frozen once it has answered, and a send nobody waits for
 * may never leave. Off Vercel the promise simply runs on.
 */
export function inBackground(work: Promise<unknown>): void {
  try {
    waitUntil(work);
  } catch {
    // No request context: the promise runs on by itself.
  }
}

export type ReportOptions = {
  readonly env?: Env;
  readonly send?: typeof fetch;
  readonly limiter?: OncePerMinute;
  readonly now?: () => Date;
  readonly sign?: Signer;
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
  // Marked before any wait, so a second layer that sees the same error
  // while the first is still sending skips it.
  if (typeof error === 'object' && error !== null) {
    if (reported.has(error)) return false;
    reported.add(error);
  }
  const now = (options.now ?? (() => new Date()))();
  const report = errorReport(error, place, env, now);
  const limiter = options.limiter ?? sharedLimiter;
  if (!limiter.first(keyOf(report), now.getTime())) return false;
  const startedAt = performance.now();
  const token = await consoleToken(env, options.sign);
  if (token === null) return false;
  const send = options.send ?? fetch;
  try {
    const res = await send(CONSOLE_ERRORS_URL, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(report),
      signal: AbortSignal.timeout(remaining(startedAt)),
    });
    if (!res.ok) process.stderr.write(`[console-errors] refused ${res.status}\n`);
    return res.ok;
  } catch (failure) {
    const why = failure instanceof Error ? failure.name : 'unknown';
    process.stderr.write(`[console-errors] not sent: ${why}\n`);
    return false;
  }
}

/** Sends an error after the answer (`inBackground`); never throws. */
export function reportInBackground(error: unknown, place: ErrorPlace): void {
  inBackground(reportToConsole(error, place));
}

export type PingOptions = {
  readonly env?: Env;
  readonly send?: typeof fetch;
  readonly sign?: Signer;
};

/**
 * A sign of life to the console (`POST /api/ingest/ping`), with the
 * token this process sends its errors with: the console then sees the
 * tie working before any real error, and a tie gone silent for 26 hours
 * in « À traiter ». Never throws; resolves to whether the console took it.
 */
export async function pingConsole(options: PingOptions = {}): Promise<boolean> {
  const env = options.env ?? process.env;
  const startedAt = performance.now();
  const token = await consoleToken(env, options.sign);
  if (token === null) return false;
  const send = options.send ?? fetch;
  try {
    const res = await send(CONSOLE_PING_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(remaining(startedAt)),
    });
    if (!res.ok) process.stderr.write(`[console-errors] ping refused ${res.status}\n`);
    return res.ok;
  } catch (failure) {
    const why = failure instanceof Error ? failure.name : 'unknown';
    process.stderr.write(`[console-errors] ping not sent: ${why}\n`);
    return false;
  }
}

/** When this process last pinged, so it pings once a day at most. */
export class DailyPing {
  #lastAt: number | null = null;

  /** True when a ping is due: never sent, or a day since the last. */
  due(now: number): boolean {
    if (this.#lastAt !== null && now - this.#lastAt < PING_EVERY_MS) return false;
    this.#lastAt = now;
    return true;
  }

  /** After a ping that did not get through: due again in an hour. */
  failed(now: number): void {
    this.#lastAt = now - PING_EVERY_MS + PING_RETRY_MS;
  }
}

const sharedPing = new DailyPing();

/**
 * Called on each request: the first one of a process, then the first one
 * of each day, sends a ping after the answer; one that fails is tried
 * again an hour later. A process with no token sends nothing.
 */
export function keepAlive(now: number = Date.now()): void {
  if (!sharedPing.due(now)) return;
  inBackground(
    pingConsole().then((ok) => {
      if (!ok) sharedPing.failed(Date.now());
    }),
  );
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
