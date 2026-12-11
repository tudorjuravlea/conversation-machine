// token.ts — gesture action tokens (SPEC 14.5). A token is an HMAC-SHA256, under a server secret, over
// { sessionId, instanceId, actionId, toolCallId, readbackDigest, slotVersion, nonce }. It binds what will be committed:
// the gesture endpoint recomputes the read-back digest and the slot version from the session store. The client gets
// the token in a data part the model never sees; the transcript stores only its sha256.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { canonicalize, sha256 } from '@engine/canonical.mjs';

export type Binding = {
  sessionId: string;
  instanceId: string;
  actionId: string;
  toolCallId: string;
  readbackDigest: string;
  slotVersion: number;
  nonce: string;
};

const b64 = (b: Buffer) => b.toString('base64url');
const mac = (secret: string, body: string) => createHmac('sha256', secret).update(body).digest();

export function mintToken(secret: string, binding: Binding): string {
  const body = b64(Buffer.from(canonicalize(binding), 'utf8'));
  return `${body}.${b64(mac(secret, body))}`;
}

/** The binding of a token whose MAC verifies under `secret`, or null. */
export function openToken(secret: string, token: unknown): Binding | null {
  if (typeof token !== 'string' || token.length > 2048) return null;
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return null;
  const want = mac(secret, body);
  const got = Buffer.from(sig, 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try { return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Binding; } catch { return null; }
}

export const tokenHash = (token: string): string => sha256(token);
export const readbackDigest = (props: unknown): string => sha256(canonicalize(props ?? null));
