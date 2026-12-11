// json-patch.mjs — the RFC 6902 subset a finding's `fix.patch` may use (SPEC 9.3): add, remove, replace and test, on
// RFC 6901 pointers ("~1" is "/", "~0" is "~"; "-" appends to an array). Pure: applyPatch returns a new document and
// never changes its input. Any operation that cannot apply as written throws, so a stale patch is never half-applied.
//
//   applyPatch(doc, ops) -> the patched copy of doc

const parse = (pointer) => {
  if (pointer === '') return [];
  if (!pointer.startsWith('/')) throw new Error(`json-patch: "${pointer}" is not a JSON Pointer`);
  return pointer.slice(1).split('/').map((t) => t.replace(/~1/g, '/').replace(/~0/g, '~'));
};

function parentOf(doc, tokens, path) {
  let cur = doc;
  for (const t of tokens.slice(0, -1)) {
    if (cur === null || typeof cur !== 'object' || !(t in cur)) throw new Error(`json-patch: ${path} does not exist`);
    cur = cur[t];
  }
  if (cur === null || typeof cur !== 'object') throw new Error(`json-patch: the parent of ${path} is not a container`);
  return cur;
}

const index = (arr, t, path, { append = false } = {}) => {
  if (append && t === '-') return arr.length;
  if (!/^(0|[1-9]\d*)$/.test(t)) throw new Error(`json-patch: "${t}" in ${path} is not an array index`);
  const i = Number(t);
  if (i > arr.length - (append ? 0 : 1)) throw new Error(`json-patch: index ${i} in ${path} is out of range`);
  return i;
};

export function applyPatch(doc, ops) {
  if (!Array.isArray(ops)) throw new Error('json-patch: a patch is an array of operations');
  let root = structuredClone(doc);
  for (const op of ops) {
    const tokens = parse(op.path);
    const value = op.value === undefined ? undefined : structuredClone(op.value);
    if (!tokens.length) {
      if (op.op === 'replace' || op.op === 'add') { root = value; continue; }
      if (op.op === 'test') { if (JSON.stringify(root) !== JSON.stringify(op.value)) throw new Error('json-patch: test failed at the root'); continue; }
      throw new Error(`json-patch: cannot ${op.op} the root`);
    }
    const parent = parentOf(root, tokens, op.path);
    const last = tokens.at(-1);
    switch (op.op) {
      case 'add':
        if (Array.isArray(parent)) parent.splice(index(parent, last, op.path, { append: true }), 0, value);
        else parent[last] = value;
        break;
      case 'remove':
        if (Array.isArray(parent)) parent.splice(index(parent, last, op.path), 1);
        else { if (!(last in parent)) throw new Error(`json-patch: ${op.path} does not exist`); delete parent[last]; }
        break;
      case 'replace':
        if (Array.isArray(parent)) parent[index(parent, last, op.path)] = value;
        else { if (!(last in parent)) throw new Error(`json-patch: ${op.path} does not exist`); parent[last] = value; }
        break;
      case 'test': {
        const cur = Array.isArray(parent) ? parent[index(parent, last, op.path)] : parent[last];
        if (JSON.stringify(cur) !== JSON.stringify(op.value)) throw new Error(`json-patch: test failed at ${op.path}`);
        break;
      }
      default:
        throw new Error(`json-patch: operation "${op.op}" is not supported`);
    }
  }
  return root;
}
