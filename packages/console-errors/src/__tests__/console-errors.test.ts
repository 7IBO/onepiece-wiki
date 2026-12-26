import { describe, expect, test } from 'bun:test';
import {
  clientErrorAsError,
  clientErrorSchema,
  CONSOLE_ERRORS_URL,
  CONSOLE_PING_URL,
  consoleToken,
  DailyPing,
  errorReport,
  OncePerMinute,
  PerMinuteBudget,
  pingConsole,
  rememberOidcToken,
  reportToConsole,
  routeOf,
  scrub,
} from '../index.ts';

const place = {
  source: 'server',
  route: '/character/monkey-d-luffy',
  method: 'get',
  routeType: 'page',
} as const;
const env = {
  CONSOLE_INGEST_TOKEN: 'secret',
  VERCEL_GIT_COMMIT_SHA: 'abc123',
  VERCEL_ENV: 'production',
};

/** Vercel's signature unavailable, as outside a Vercel function. */
const sign = async (): Promise<string> => {
  throw new Error('no request context');
};

type Call = { readonly url: string; readonly init: RequestInit; };

function recorder(status = 202): { readonly calls: Call[]; readonly send: typeof fetch; } {
  const calls: Call[] = [];
  const send = (async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(null, { status });
  }) as typeof fetch;
  return { calls, send };
}

describe('scrub', () => {
  test('takes out what may name someone', () => {
    expect(scrub('mail luffy@example.com now')).toBe('mail [email] now');
    expect(scrub('see https://onepiece.wiki/character/x?ref=1')).toBe('see https://onepiece.wiki');
    expect(scrub('id 1234567 kept 12345')).toBe('id <n> kept 12345');
    expect(scrub('value "Monkey D. Luffy" refused')).toBe('value <str> refused');
    expect(scrub("it's 'quoted'")).toBe("it's <str>");
  });
});

describe('routeOf', () => {
  test('drops the query string and the fragment', () => {
    expect(routeOf('/search?q=luffy#top')).toBe('/search');
  });
});

describe('errorReport', () => {
  test('builds the common format', () => {
    const error = new TypeError('boom at chapter 1044');
    error.stack =
      'TypeError: boom\n    at load (/var/task/server.mjs:10:5)\n    at run (/var/task/server.mjs:20:1)';
    const at = new Date('2026-12-09T00:00:00Z');
    expect(errorReport(error, place, env, at)).toEqual({
      source: 'server',
      name: 'TypeError',
      message: 'boom at chapter 1044',
      stack: '    at load (/var/task/server.mjs:10:5)\n    at run (/var/task/server.mjs:20:1)',
      route: '/character/monkey-d-luffy',
      method: 'GET',
      version: 'abc123',
      environment: 'production',
      at: '2026-12-09T00:00:00.000Z',
      routeType: 'page',
    });
  });

  test('keeps the script path of a browser frame, not its query', () => {
    const error = new Error('x');
    error.stack =
      'Error: x\n    at f (https://onepiece.wiki/assets/index-Ab12.js?v=1:3:4)\n    at g (https://cdn.example.com/a/b.js:1:1)';
    expect(errorReport(error, place, {}).stack).toBe(
      '    at f (/assets/index-Ab12.js:3:4)\n    at g (https://cdn.example.com',
    );
  });

  test('accepts a thrown string and has no stack', () => {
    const report = errorReport('plain', place, {});
    expect(report.name).toBe('Error');
    expect(report.message).toBe('plain');
    expect(report.stack).toBeNull();
    expect(report.version).toBeNull();
    expect(report.environment).toBe('local');
  });
});

describe('OncePerMinute', () => {
  test('lets a key through once a minute', () => {
    const limiter = new OncePerMinute();
    expect(limiter.first('a', 0)).toBe(true);
    expect(limiter.first('a', 59_999)).toBe(false);
    expect(limiter.first('b', 1)).toBe(true);
    expect(limiter.first('a', 60_000)).toBe(true);
  });
});

describe('PerMinuteBudget', () => {
  test('lets a fixed number through each minute', () => {
    const budget = new PerMinuteBudget(2);
    expect([budget.take(0), budget.take(1), budget.take(2)]).toEqual([true, true, false]);
    expect(budget.take(60_000)).toBe(true);
  });
});

describe('reportToConsole', () => {
  test('sends nothing without a token', async () => {
    const { calls, send } = recorder();
    expect(await reportToConsole(new Error('x'), place, { env: {}, send })).toBe(false);
    expect(calls).toHaveLength(0);
  });

  test('posts the report with the bearer token', async () => {
    const { calls, send } = recorder();
    const sent = await reportToConsole(new Error('x'), place, {
      env,
      send,
      sign,
      limiter: new OncePerMinute(),
    });
    expect(sent).toBe(true);
    expect(calls).toHaveLength(1);
    const call = calls[0];
    expect(call?.url).toBe(CONSOLE_ERRORS_URL);
    expect(new Headers(call?.init.headers).get('authorization')).toBe('Bearer secret');
    expect(JSON.parse(String(call?.init.body))).toMatchObject({
      name: 'Error',
      message: 'x',
      route: place.route,
    });
  });

  test('sends the same error once a minute, and a given object once', async () => {
    const { calls, send } = recorder();
    const limiter = new OncePerMinute();
    const now = (): Date => new Date(0);
    await reportToConsole(new Error('page 12 failed'), place, { env, send, sign, limiter, now });
    await reportToConsole(new Error('page 13 failed'), place, { env, send, sign, limiter, now });
    const once = new Error('other');
    await reportToConsole(once, place, { env, send, sign, limiter: new OncePerMinute(), now });
    await reportToConsole(once, place, { env, send, sign, limiter: new OncePerMinute(), now });
    expect(calls).toHaveLength(2);
  });

  test('never throws when the console is down or refuses', async () => {
    const down = (async () => {
      throw new Error('network');
    }) as unknown as typeof fetch;
    expect(
      await reportToConsole(new Error('a'), place, {
        env,
        sign,
        send: down,
        limiter: new OncePerMinute(),
      }),
    ).toBe(
      false,
    );
    const { send } = recorder(401);
    expect(
      await reportToConsole(new Error('b'), place, {
        env,
        send,
        sign,
        limiter: new OncePerMinute(),
      }),
    ).toBe(false);
  });
});

describe('consoleToken', () => {
  const signed = async (): Promise<string> => 'signed.jwt.token';

  test('signs with Vercel in production, before the hand-set token', async () => {
    expect(await consoleToken(env, signed)).toBe('signed.jwt.token');
  });

  test('falls back to the hand-set token when the signature fails', async () => {
    expect(await consoleToken(env, sign)).toBe('secret');
  });

  test('never signs off production: the console refuses a preview', async () => {
    let asked = false;
    const watch = async (): Promise<string> => {
      asked = true;
      return 'x';
    };
    expect(await consoleToken({ VERCEL_ENV: 'preview' }, watch)).toBeNull();
    expect(asked).toBe(false);
  });

  test('logs why the signature failed, not only its kind', async () => {
    const refused = async (): Promise<string> => {
      throw new Error(
        'Failed to exchange token: audience not allowed\n  for eyJhbGc.eyJzdWIi.c2ln',
      );
    };
    const lines: string[] = [];
    const write = process.stderr.write;
    process.stderr.write = ((line: string): boolean => {
      lines.push(line);
      return true;
    }) as typeof process.stderr.write;
    try {
      await consoleToken({ VERCEL_ENV: 'production' }, refused);
    } finally {
      process.stderr.write = write;
    }
    expect(lines.join('')).toBe(
      '[console-errors] no signature: Error Failed to exchange token: audience not allowed for [jwt]\n',
    );
  });

  test('signs with the token of the last request when the runtime gives no context', async () => {
    const asked: Array<{ url: string; body: unknown; }> = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      asked.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return Response.json({ token: 'exchanged.jwt.token' });
    }) as typeof fetch;
    const before = process.env['VERCEL_OIDC_TOKEN'];
    delete process.env['VERCEL_OIDC_TOKEN'];
    try {
      rememberOidcToken(new Headers({ 'x-vercel-oidc-token': 'request.jwt.token' }));
      expect(await consoleToken({ VERCEL_ENV: 'production' })).toBe('exchanged.jwt.token');
    } finally {
      globalThis.fetch = realFetch;
      if (before !== undefined) process.env['VERCEL_OIDC_TOKEN'] = before;
    }
    expect(asked).toEqual([
      {
        url: 'https://oidc.vercel.com/~token',
        body: { token: 'request.jwt.token', aud: 'https://console.7ibo.dev' },
      },
    ]);
  });

  test('gives up on a signature that hangs', async () => {
    const hangs = (): Promise<string> => new Promise(() => {});
    expect(await consoleToken({ VERCEL_ENV: 'production' }, hangs)).toBeNull();
  });
});

describe('pingConsole', () => {
  test('posts a sign of life with the token, and nothing without one', async () => {
    const { calls, send } = recorder(200);
    expect(await pingConsole({ env, send, sign })).toBe(true);
    expect(calls[0]?.url).toBe(CONSOLE_PING_URL);
    expect(new Headers(calls[0]?.init.headers).get('authorization')).toBe('Bearer secret');
    expect(await pingConsole({ env: {}, send, sign })).toBe(false);
    expect(calls).toHaveLength(1);
  });

  test('a day passes between two pings of a process', () => {
    const ping = new DailyPing();
    const day = 24 * 60 * 60 * 1_000;
    expect(ping.due(0)).toBe(true);
    expect(ping.due(day - 1)).toBe(false);
    expect(ping.due(day)).toBe(true);
    ping.failed(day);
    expect(ping.due(day + 60 * 60 * 1_000 - 1)).toBe(false);
    expect(ping.due(day + 60 * 60 * 1_000)).toBe(true);
  });
});

describe('client errors', () => {
  test('the relay accepts the shape and nothing more', () => {
    const ok = { name: 'TypeError', message: 'x', stack: null, route: '/' };
    expect(clientErrorSchema.safeParse(ok).success).toBe(true);
    expect(clientErrorSchema.safeParse({ ...ok, cookie: 'web_progress=1' }).success).toBe(false);
    expect(clientErrorSchema.safeParse({ ...ok, message: 'x'.repeat(4_001) }).success).toBe(false);
  });

  test('rebuilds an Error from the relay body', () => {
    const error = clientErrorAsError({ name: '', message: 'm', stack: null, route: '/' });
    expect(error.name).toBe('Error');
    expect(error.message).toBe('m');
  });
});
