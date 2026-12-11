// request.ts — what both routes do before anything else: a size cap on the body (M3-EVAL E3-04) and the session id
// shape (E3-13). A body over MAX_BODY is refused with 413 before it is parsed; a malformed id never reaches a store.
// The body is read as a stream with a running byte count and the read stops at the cap (M6-EVAL E6-03): a chunked body
// with no Content-Length is never buffered past the cap.

/** The largest request body either route reads, in bytes, unless the deployment sets CM_MAX_BODY_BYTES (lib/limits.ts). The client sends only the newest message (SPEC 16.2). */
export const MAX_BODY = 64 * 1024;
export const SESSION_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** The body as text, or null when it is larger than `max` bytes; reading stops at the first byte past the cap. */
export async function readCapped(req: Request, max = MAX_BODY): Promise<string | null> {
  if (Number(req.headers.get('content-length') ?? 0) > max) return null;
  if (!req.body) return '';
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.byteLength; }
  return new TextDecoder().decode(all);
}

export async function readCappedJson(req: Request, max = MAX_BODY): Promise<{ body: Record<string, unknown> } | { status: 400 | 413 }> {
  const text = await readCapped(req, max);
  if (text === null) return { status: 413 };
  try {
    const body = JSON.parse(text) as unknown;
    return body && typeof body === 'object' && !Array.isArray(body) ? { body: body as Record<string, unknown> } : { status: 400 };
  } catch {
    return { status: 400 };
  }
}
