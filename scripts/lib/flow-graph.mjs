// flow-graph.mjs — graph views of one flow, for G0 (SPEC 10). Breadth-first, node ids in file order.
//
// edges(lock, flow, node) -> [{ to, kind }] where kind is the event of an edge ("default", an `on`
//   event, "condition"), "human" for the node's human route, or "exhausted" for its ladder's
//   on_exhausted target. Only targets inside the same flow are returned.
// reachable(lock, flow) -> Set of node ids reachable from `start`.
// cycles(lock, flow) -> arrays of node ids, one per strongly connected component that holds a cycle.
// forward(lock, flow, init, transfer) -> Map nodeId -> IN set, an intersection data flow over `edges`:
//   IN(start) = init; OUT along an edge = transfer(node, edge, IN); IN(n) = intersection of the OUTs
//   of the edges into n. Unreached nodes are absent.

export function edges(lock, flow, node) {
  const out = [];
  const add = (to, kind) => { if (to && flow.nodes.some((n) => n.id === to)) out.push({ to, kind }); };
  if (node.next?.default) add(node.next.default, 'default');
  for (const r of node.next?.on ?? []) add(r.to, r.when.event ?? 'condition');
  const same = (ref) => (ref && ref.startsWith(`${flow.id}/`) ? ref.slice(flow.id.length + 1) : null);
  if (node.human) add(same(node.human), 'human');
  if (node.kind === 'ask' && node.repair) {
    const ladder = lock.repair.ladders.find((l) => l.id === node.repair);
    if (ladder) add(same(ladder.on_exhausted.to), 'exhausted');
  }
  return out;
}

export function reachable(lock, flow) {
  const seen = new Set();
  if (!flow.nodes.some((n) => n.id === flow.start)) return seen;
  const queue = [flow.start];
  seen.add(flow.start);
  while (queue.length) {
    const id = queue.shift();
    const node = flow.nodes.find((n) => n.id === id);
    for (const e of edges(lock, flow, node)) if (!seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
  }
  return seen;
}

export function cycles(lock, flow) {
  // Tarjan's strongly connected components, iterating nodes in file order.
  let index = 0;
  const idx = new Map(); const low = new Map(); const onStack = new Set(); const stack = []; const out = [];
  const succ = (id) => edges(lock, flow, flow.nodes.find((n) => n.id === id)).map((e) => e.to);
  const visit = (v) => {
    idx.set(v, index); low.set(v, index); index++;
    stack.push(v); onStack.add(v);
    for (const w of succ(v)) {
      if (!idx.has(w)) { visit(w); low.set(v, Math.min(low.get(v), low.get(w))); }
      else if (onStack.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)));
    }
    if (low.get(v) === idx.get(v)) {
      const comp = [];
      let w;
      do { w = stack.pop(); onStack.delete(w); comp.push(w); } while (w !== v);
      if (comp.length > 1 || succ(v).includes(v)) out.push(comp.reverse());
    }
  };
  for (const n of flow.nodes) if (!idx.has(n.id)) visit(n.id);
  return out;
}

export function forward(lock, flow, init, transfer) {
  const IN = new Map([[flow.start, new Set(init)]]);
  let changed = true;
  for (let round = 0; changed && round < 500; round++) {
    changed = false;
    for (const node of flow.nodes) {
      if (!IN.has(node.id)) continue;
      for (const e of edges(lock, flow, node)) {
        const out = transfer(node, e, IN.get(node.id));
        const prev = IN.get(e.to);
        const next = prev ? new Set([...prev].filter((x) => out.has(x))) : new Set(out);
        if (!prev || prev.size !== next.size) { IN.set(e.to, next); changed = true; }
      }
    }
  }
  return IN;
}
