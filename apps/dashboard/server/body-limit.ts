/**
 * The largest body a write may carry. Images go straight to R2, never
 * through here, and the largest entity of the corpus weighs a few
 * kB: past this size a body is not an edit. A list of invalid items costs
 * the validator some 250 times its own weight in memory, so the limit
 * is what keeps one request from taking the whole function down.
 */
export const MAX_BODY_BYTES = 256_000;

/**
 * The same request with its body already read, or null when the body is
 * larger than `max`. The bytes are counted as they arrive: a sender may
 * leave `content-length` out (a chunked body), and a declared size over
 * the limit is refused without reading anything.
 */
export async function withBoundedBody(req: Request, max: number): Promise<Request | null> {
  if (Number(req.headers.get('content-length') ?? '0') > max) return null;
  if (req.body === null) return req;
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    // eslint-disable-next-line no-await-in-loop -- a stream reads in order
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      // eslint-disable-next-line no-await-in-loop -- leaves the loop
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  // oxlint-disable-next-line unicorn/no-invalid-fetch-options -- the method is `req`'s, a write
  return new Request(req, { body });
}
