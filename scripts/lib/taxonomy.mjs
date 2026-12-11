// taxonomy.mjs — the intent taxonomy (SPEC 31.5; D-093, D-094). PLAN step 46. Pure; shared by G0 (g0-intents.mjs,
// CM-INTENT-001 to 003, 005, 008), `cm report intents`, analytics roll-ups (31.7) and discovery (31.8).
//
//   ROOTS                     the two reserved roots, 'dialog' and 'oos'.
//   MAX_DEPTH, MAX_PATH       3 segments, 64 characters.
//   nodesOf(lock)             -> [{ path, description, reserved, depth, parent }] in lock order; `parent` is the path less
//                                its last segment, or null for a root. [] when the lock has no taxonomy.
//   leaves(lock)              -> string[] the paths no other node descends from, in lock order.
//   levels(path)              -> { l0, l1 } the first one and two segments of a path, for roll-ups (null when absent).
//   intentPath(lock, intent)  -> string | null the intent's `taxonomy` leaf; `intent` is an intent object or its id.
//   pathProblems(path)        -> string[] what is wrong with a path's grammar or length (depth is judged apart).
// A path is a string; the schema keeps it a plain bounded string (D-132), so the grammar is judged here.

export const ROOTS = Object.freeze(['dialog', 'oos']);
export const MAX_DEPTH = 3;
export const MAX_PATH = 64;
const SEGMENT = /^[a-z][a-z0-9-]{0,23}$/;

const parentOf = (path) => {
  const k = path.lastIndexOf('.');
  return k < 0 ? null : path.slice(0, k);
};

export function nodesOf(lock) {
  const nodes = lock?.intent_taxonomy?.nodes;
  if (!Array.isArray(nodes)) return [];
  return nodes.map((n) => {
    const path = String(n.path);
    return { path, description: n.description, reserved: n.reserved === true, depth: path.split('.').length, parent: parentOf(path) };
  });
}

export function leaves(lock) {
  const nodes = nodesOf(lock);
  const parents = new Set(nodes.map((n) => n.parent).filter((p) => p !== null));
  return nodes.filter((n) => !parents.has(n.path)).map((n) => n.path);
}

export function levels(path) {
  const segs = typeof path === 'string' && path ? path.split('.') : [];
  return { l0: segs[0] ?? null, l1: segs.length >= 2 ? segs.slice(0, 2).join('.') : null };
}

export function intentPath(lock, intent) {
  const i = typeof intent === 'string' ? (lock?.intents ?? []).find((x) => x.id === intent) : intent;
  return typeof i?.taxonomy === 'string' ? i.taxonomy : null;
}

export function pathProblems(path) {
  const out = [];
  if (path.length > MAX_PATH) out.push(`is ${path.length} characters long, more than ${MAX_PATH}`);
  const bad = path.split('.').filter((s) => !SEGMENT.test(s));
  if (bad.length) out.push(`has segment(s) ${bad.map((s) => JSON.stringify(s)).join(', ')} outside the grammar [a-z][a-z0-9-]{0,23}`);
  return out;
}
