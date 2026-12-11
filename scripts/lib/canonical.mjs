// canonical.mjs — canonical JSON and hashes (SPEC 6.1).
//
// canonicalize(value) -> string: every string (keys included) NFC-normalised; object keys sorted by
// UTF-16 code unit; arrays keep their order; numbers in shortest round-trip form (-0 becomes 0);
// two-space indent; LF line endings; one trailing LF. A stable subset of RFC 8785 plus pretty printing.
// canonicalBytes(value) -> Buffer (UTF-8, no BOM). sha256(data) -> 64 hex. canonicalHash(value).
import { createHash } from 'node:crypto';

function normalise(v) {
  if (typeof v === 'string') return v.normalize('NFC');
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error('canonicalize: non-finite number');
    return Object.is(v, -0) ? 0 : v;
  }
  if (Array.isArray(v)) return v.map(normalise);
  if (v && typeof v === 'object') {
    const out = {};
    const entries = Object.keys(v).map((k) => [k.normalize('NFC'), v[k]]);
    entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    for (let n = 1; n < entries.length; n++) {
      if (entries[n][0] === entries[n - 1][0]) throw new Error(`canonicalize: keys collide after NFC: ${entries[n][0]}`);
    }
    for (const [k, val] of entries) Object.defineProperty(out, k, { value: normalise(val), enumerable: true });
    return out;
  }
  return v;
}

export function canonicalize(value) {
  return JSON.stringify(normalise(value), null, 2) + '\n';
}

export function canonicalBytes(value) {
  return Buffer.from(canonicalize(value), 'utf8');
}

export function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

export function canonicalHash(value) {
  return sha256(canonicalBytes(value));
}
