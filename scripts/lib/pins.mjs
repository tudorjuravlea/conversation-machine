// pins.mjs — the Node major and Unicode version every gate is pure under (SPEC 9.5).
//
// Normalisation, `\p{…}` classes and case mapping come from the Node build, so a gate's verdict is a
// function of these two values. CONTRACT.md states the same pins; contract-guard checks they agree.
// `checkPins()` returns a message when the host differs (callers exit 2), or null.

export const NODE_MAJOR = 24;
export const UNICODE_VERSION = '17.0';

export function hostPins(fake = {}) {
  return {
    node: fake.node ?? process.versions.node,
    unicode: fake.unicode ?? process.versions.unicode,
  };
}

export function checkPins(fake = {}) {
  const h = hostPins(fake);
  const major = Number(String(h.node).split('.')[0]);
  if (major !== NODE_MAJOR) return `Node major ${major} differs from the pinned ${NODE_MAJOR}`;
  if (h.unicode !== UNICODE_VERSION) return `Unicode ${h.unicode} differs from the pinned ${UNICODE_VERSION}`;
  return null;
}
