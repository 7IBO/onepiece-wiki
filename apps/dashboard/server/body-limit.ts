/**
 * The largest body a write may carry. Images go straight to R2, never
 * through here, and the largest entity of the corpus (Luffy) weighs
 * under 30 kB: past this size a body is not an edit. A list of invalid items costs
 * the validator some 250 times its own weight in memory, so the limit
 * is what keeps one request from taking the whole function down.
 */
export const MAX_BODY_BYTES = 256_000;

/** How long a sender may take to deliver its body. */
const BODY_TIMEOUT_MS = 10_000;

/** Why a body was not read: its size, or a sender cut off or too slow. */
export type BodyRefusal = 'too-large' | 'incomplete';

/**
 * The same request with its body already read, or why it was not. The
 * bytes are counted as they arrive: a sender may leave `content-length`
 * out (a chunked body), and a declared size over the limit is refused
 * without reading anything.
 */
export async function withBoundedBody(
  req: Request,
  max: number,
  timeoutMs: number = BODY_TIMEOUT_MS,
): Promise<Request | BodyRefusal> {
  if (Number(req.headers.get('content-length') ?? '0') > max) return 'too-large';
  if (req.body === null) return req;
  const reader = req.body.getReader();
  const stop = (): void => void reader.cancel().catch(() => undefined);
  let late = false;
  const timer = setTimeout(() => {
    late = true;
    stop();
  }, timeoutMs);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      // eslint-disable-next-line no-await-in-loop -- a stream reads in order
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        stop();
        return 'too-large';
      }
      chunks.push(value);
    }
  } catch {
    return 'incomplete';
  } finally {
    clearTimeout(timer);
  }
  // A cancelled reader ends like a finished one.
  if (late) return 'incomplete';
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  // Built from its parts: under Node the server hands over its own
  // wrapper, which the native constructor refuses as a source.
  const { method, headers } = req;
  // oxlint-disable-next-line unicorn/no-invalid-fetch-options -- only writes come here
  return new Request(req.url, { method, headers, body });
}
