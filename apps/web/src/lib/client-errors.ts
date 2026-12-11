/**
 * The browser's half of the error reporting (/docs/MONITORING.md): a
 * render error caught by the router, or an uncaught error or rejection
 * thrown by the site's own scripts, is posted to `/api/client-error`,
 * which checks it and sends it on to the console. Errors from browser
 * extensions or other origins are ignored; a page sends at most five
 * reports, each distinct error once.
 */
const RELAY = '/api/client-error';
const MAX_PER_PAGE = 5;

const sent = new Set<string>();
let installed = false;

type ClientErrorBody = {
  readonly name: string;
  readonly message: string;
  readonly stack: string | null;
  readonly route: string;
};

export function toClientErrorBody(error: unknown, route: string): ClientErrorBody {
  if (error instanceof Error) {
    return {
      name: error.name.slice(0, 200),
      message: error.message.slice(0, 4_000),
      stack: error.stack?.slice(0, 16_000) ?? null,
      route: route.slice(0, 2_000),
    };
  }
  return {
    name: 'Error',
    message: String(error).slice(0, 4_000),
    stack: null,
    route: route.slice(0, 2_000),
  };
}

/** Whether a stack or a script address points at this site's own code. */
export function isOwnCode(text: string | null | undefined, origin: string): boolean {
  return text !== null && text !== undefined && text.includes(origin);
}

export function reportClientError(error: unknown): void {
  if (typeof window === 'undefined' || sent.size >= MAX_PER_PAGE) return;
  const body = toClientErrorBody(error, window.location.pathname);
  const key = `${body.name}\n${body.message}`;
  if (sent.has(key)) return;
  sent.add(key);
  void fetch(RELAY, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => undefined);
}

/** Listens for uncaught errors of the site's own scripts, once per page. */
export function installClientErrorListeners(): void {
  if (typeof window === 'undefined' || installed) return;
  installed = true;
  const origin = window.location.origin;
  window.addEventListener('error', (event) => {
    if (isOwnCode(event.filename, origin)) reportClientError(event.error ?? event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason: unknown = event.reason;
    if (reason instanceof Error && isOwnCode(reason.stack, origin)) reportClientError(reason);
  });
}
