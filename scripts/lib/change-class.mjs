// change-class.mjs — the computed change class of a re-frozen lock (SPEC 6.2).
//
// changeClass(previous, next) -> { class: "none" | "patch" | "minor" | "major", changed: [ids] }.
// Both locks are flattened to leaves keyed by path. Arrays of entries with an `id` (or `key`) are keyed
// by that id, never by position, so reordering is not a change. Every changed leaf is classed by a fixed
// table; any path the table does not list is MAJOR. `changed` holds the id of the outermost keyed entry
// each change sits in (or the section name when there is none), sorted by UTF-16 code unit.
//
//   ignored  /meta/status, /meta/version, /meta/updated, /meta/lineage (freeze's own bookkeeping)
//   patch    a modified description or title that is never verbatim (the PATCH_TEXT table);
//            an added provenance source (".../provenance/source_ids/<n>"); added provenance spans
//            (".../provenance/spans/...") and added fact tags ("/facts/[id]/tags/<n>") (SPEC 6.2, 1.3.0); a span
//            migrated from `lines` to `paragraph` on the same source (1.4.0)
//   minor    a whole new entry in facts, intents, flows, components, audiences or decisions
//   major    everything else: rewording approved content, raising a cap, any removal, a new link,
//            a new approved content key, a changed recogniser, privacy rule, switch default, ...; and (1.3.0) any
//            change of visibility, resolution, when, switch_cases, trigger cases, language_policy, redact_shapes,
//            payload.context, listen, a bind.facts filter or an external profile hash (meta.profiles). A new fact
//            with `when` is minor, as any new fact.
//   1.8.0    (SPEC 31.0 "Change classes"; PLAN step 42) patch: adding or changing a fact's key, criticality or
//            source_version, a term's definition, scope_note or change_notes, a taxonomy node's description, a mapping
//            record, a register's when_text, a trait's behaviour_text, and any provenance `bound` row (written by
//            cm freeze, rewritten by --reconfirm). Minor: a new term, a new taxonomy node, a new closing, a register
//            example where the register had none, an intent's taxonomy on a lock that had no intent_taxonomy. Major,
//            by the default: certainty, companions, supersedes, a status set to superseded, any term label, broader,
//            related, homograph_of, recogniser terms, precedence, oos_corpus, a refusal shape, a closing's parts, a
//            changed register example and an intent's taxonomy once set. Taxonomy nodes are keyed by `path`.

const IGNORED = [/^\/meta\/(status|version|updated)$/, /^\/meta\/lineage(\/|$)/];
const PATCH_TEXT = [
  /^\/intents\/\[[^\]]+\]\/description$/, /^\/audiences\/\[[^\]]+\]\/description$/,
  /^\/scope\/(in|out)\/\[[^\]]+\]\/description$/, /^\/switches\/\[[^\]]+\]\/description$/,
  /^\/commitments\/\[[^\]]+\]\/description$/, /^\/banned\/behaviours\/\[[^\]]+\]\/description$/,
  /^\/flows\/\[[^\]]+\]\/title$/, /^\/sources\/\[[^\]]+\]\/title$/,
];
const PATCH_ADD = [/\/provenance\/source_ids\/\d+$/, /\/provenance\/spans(\/|$)/, /^\/facts\/\[[^\]]+\]\/tags\/\d+$/];
const MINOR_SECTIONS = new Set(['facts', 'intents', 'flows', 'components', 'audiences', 'decisions', 'fact_topics', 'records', 'terms', 'closings']);
// 1.8.0 (SPEC 31.0): leaves that are patch when added or changed (a removal stays major).
const PATCH_18 = [
  /^\/facts\/\[[^\]]+\]\/(key|criticality)$/, /^\/facts\/\[[^\]]+\]\/source_version(\/|$)/,
  /^\/terms\/\[[^\]]+\]\/(definition|scope_note|change_notes)(\/|$)/,
  /^\/intent_taxonomy\/nodes\/\[[^\]]+\]\/description$/, /^\/intent_taxonomy\/mappings(\/|$)/,
  /^\/registers\/\[[^\]]+\]\/when_text(\/|$)/, /^\/persona\/traits\/\[[^\]]+\]\/behaviour_text(\/|$)/,
  /\/provenance\/bound(\/|$)/,
];
// 1.4.0 (SPEC 6.2): adding node `facts` (a prefetch) is minor; adding `fact_topics` entries is minor (MINOR_SECTIONS).
const MINOR_ADD = [/^\/flows\/\[[^\]]+\]\/nodes\/\[[^\]]+\]\/facts(\/|$)/];

const keyOf = (x, path = '') => (x && typeof x === 'object' && !Array.isArray(x)
  ? (typeof x.id === 'string' ? x.id : typeof x.key === 'string' ? x.key : path === '/intent_taxonomy/nodes' && typeof x.path === 'string' ? x.path : null)
  : null);

function flatten(v, path, out) {
  if (Array.isArray(v)) {
    if (v.length && v.every((x) => keyOf(x, path) !== null)) for (const x of v) flatten(x, `${path}/[${keyOf(x, path)}]`, out);
    else if (!v.length) out.set(path, '[]');
    else v.forEach((x, i) => flatten(x, `${path}/${i}`, out));
  } else if (v && typeof v === 'object') {
    const keys = Object.keys(v);
    if (!keys.length) out.set(path, '{}');
    for (const k of keys) flatten(v[k], `${path}/${k.replace(/~/g, '~0').replace(/\//g, '~1')}`, out);
  } else out.set(path, JSON.stringify(v));
  return out;
}

const firstId = (path) => {
  const m = /\/\[([^\]]+)\]/.exec(path);
  return m ? m[1] : path.split('/')[1];
};
const entryPath = (path) => {
  const m = /^(\/[^[]*?\/\[[^\]]+\])/.exec(path);
  return m ? m[1] : null;
};
const RANK = { none: 0, patch: 1, minor: 2, major: 3 };

export function changeClass(previous, next) {
  const a = flatten(previous, '', new Map());
  const b = flatten(next, '', new Map());
  const prevEntries = new Set([...a.keys()].map(entryPath).filter(Boolean));
  let cls = 'none';
  const changed = new Set();
  const bump = (c, path) => { if (RANK[c] > RANK[cls]) cls = c; changed.add(firstId(path)); };
  const paths = new Set([...a.keys(), ...b.keys()]);
  // 1.4.0 migration (SPEC 6.2): a span that was `lines` and is now a `paragraph` span of the same source is patch.
  const SPAN = /^(.*\/provenance\/spans\/\d+)\//;
  const migrated = (p) => {
    const m = SPAN.exec(p);
    if (!m) return false;
    const q = m[1];
    return a.has(`${q}/lines/0`) && b.has(`${q}/paragraph`) && a.get(`${q}/source_id`) === b.get(`${q}/source_id`);
  };
  for (const p of [...paths].sort()) {
    if (a.get(p) === b.get(p)) continue;
    if (IGNORED.some((re) => re.test(p))) continue;
    if (migrated(p)) { bump('patch', p); continue; }
    // 1.4.0: freeze rewrites the deprecated node voice `model` to its synonym `free` (patch).
    if (/^\/flows\/\[[^\]]+\]\/nodes\/\[[^\]]+\]\/voice$/.test(p) && a.get(p) === '"model"' && b.get(p) === '"free"') { bump('patch', p); continue; }
    const added = !a.has(p);
    const entry = entryPath(p);
    const section = p.split('/')[1];
    // 1.8.0 (SPEC 31.0).
    if (b.has(p) && PATCH_18.some((re) => re.test(p)) && !(added && entry && !prevEntries.has(entry) && MINOR_SECTIONS.has(section) && entry.split('/').length === 3)) { bump('patch', p); continue; }
    if (added && entry && entry.startsWith('/intent_taxonomy/nodes/') && !prevEntries.has(entry)) { bump('minor', p); continue; }
    const reg = /^(\/registers\/\[[^\]]+\])\/example(\/|$)/.exec(p);
    if (added && reg && ![...a.keys()].some((k) => k.startsWith(`${reg[1]}/example/`))) { bump('minor', p); continue; }
    if (added && /^\/intents\/\[[^\]]+\]\/taxonomy$/.test(p) && ![...a.keys()].some((k) => k.startsWith('/intent_taxonomy/'))) { bump('minor', p); continue; }
    if (added && entry && !prevEntries.has(entry) && MINOR_SECTIONS.has(section) && entry.split('/').length === 3) bump('minor', p);
    else if (added && PATCH_ADD.some((re) => re.test(p))) bump('patch', p);
    else if (added && MINOR_ADD.some((re) => re.test(p)) && ![...a.keys()].some((k) => k.startsWith(p.replace(/(\/facts)\/.*$/, '$1/')))) bump('minor', p);
    else if (!added && b.has(p) && PATCH_TEXT.some((re) => re.test(p))) bump('patch', p);
    else bump('major', p);
  }
  return { class: cls, changed: [...changed].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0)) };
}

/** Bump a semver string by class. */
export function bumpVersion(version, cls) {
  const [M, m, p] = version.split('.').map(Number);
  if (cls === 'major') return `${M + 1}.0.0`;
  if (cls === 'minor') return `${M}.${m + 1}.0`;
  if (cls === 'patch') return `${M}.${m}.${p + 1}`;
  return version;
}
