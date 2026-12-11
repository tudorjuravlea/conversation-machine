// g0-facts.mjs — G0 part: facts that know their validity, version, certainty and caveats (SPEC 31.1 A1 to A6;
// D-097, D-100 to D-104). Built by PLAN step 52. Pure, like g0.mjs: it reads the snapshot only through ctx.
//
// checkFacts(lock, ctx) -> { findings: [{ rule, pointer, detail, level?, fix?, payload?, criticality? }] }
//   Called by runG0 (scripts/lib/g0.mjs) once per lock, after the v1 rules, with the same ctx (text(sid), span(span),
//   candidates(sid), bytes(locator), answerSummary(iid), atLeast(version): meta.schemaVersion is at least version).
//   runG0 keeps a finding only when its rule is one of RULE_IDS and `reported()` lets it through (v1, or later with
//   includeLater). Every ERROR carries its own `fix` (CM-META-007). `payload` is the kind of the offending figure or
//   value and `criticality` the highest criticality among the facts the finding names (SPEC 31.3, D-142).
//
// The rules (CM-FACT-006 and 007 are "1.5.0+" since PLAN step 57: they judge the certainty field a lock gains at schema
// 1.5.0, so an older lock gets one SKIP each, D-092; the others apply to every lock, and CM-FACT-002's key requirement
// starts at 1.5.0):
//   CM-FACT-001  supersession: every `supersedes` id names a fact with status superseded, the same `key` and the same
//                `when`; every superseded fact is named by exactly one superseder; no cycle; when both carry dates,
//                the superseded fact's valid_to (else source_version.date) is earlier than the superseder's valid_from
//                (else source_version.date).
//   CM-FACT-002  from 1.5.0 a fact with a value has a key; two current public facts (not superseded, not named by a
//                `supersedes`, not deprecated, validity windows overlapping, an open bound overlapping) with the same
//                key and `when` and different value.canonical conflict, unless they share a variant_group.
//   CM-FACT-003  every `provenance.bound` row (anywhere in the lock) names a source and equals its current sha256; the
//                fix patches the hash only when every span of the entry carries a quote that still resolves.
//   CM-FACT-004  no figure of a fact or approved content entry traces only to a figure a repair corrected (repairs.mjs
//                re-run on the cited candidates; an unambiguous repair only; the cited interview answers count as
//                traces too). The fix names the later value.
//   CM-FACT-005  (WARN) a fact's cited span holds an ambiguous repair and no approved decision names the fact (its
//                `decision_id`, or a decision whose `scope` is the fact id).
//   CM-FACT-006  certainty well formed in every language (see 31.1 A4); a firm fact's statement has no approximator or
//                hedge in a figure's claim window.
//   CM-FACT-007  a firm fact's traced figure has no approximator, hedge or evidential in its claim window in the cited
//                source text.
//   CM-FACT-008  every companion has anchors in every language, each found (match fold, word boundaries) in the fact's
//                statement or the named companion fact's; a named companion fact exists, is public, not deprecated and
//                not superseded.
import { loadProfile, prepare, matchFold, containsPhrase } from './text.mjs';
import { extractFigures } from './figures.mjs';
import { markersIn, claimWindow } from './markers.mjs';
import { findRepairs, markRepairs } from './repairs.mjs';
import { figureTerms } from './terms.mjs';
import { canonicalize } from './canonical.mjs';
import { isPublic } from './facts.mjs';

export const RULE_IDS = Object.freeze(['CM-FACT-001', 'CM-FACT-002', 'CM-FACT-003', 'CM-FACT-004', 'CM-FACT-005', 'CM-FACT-006', 'CM-FACT-007', 'CM-FACT-008']);

const CLASS_LIST = Object.freeze({ approximate: 'approximators', hedged: 'hedges', attributed: 'evidentials' });
const FIGURE_TYPES = new Set(['money', 'number', 'percent', 'date', 'time', 'duration']);
const PAYLOADS = new Set(['money', 'percent', 'date', 'time', 'duration', 'number', 'url', 'email', 'phone', 'text']);
const RANK = { safety: 3, financial: 2, legal: 2, general: 1 };

const payloadOf = (kind) => (PAYLOADS.has(kind) ? kind : undefined);
/** The highest criticality among `facts` (absent when none sets one). */
function criticalityOf(...facts) {
  let best;
  for (const f of facts) {
    const c = f?.criticality;
    if (c && (!best || RANK[c] > RANK[best])) best = c;
  }
  return best;
}
const sameWhen = (a, b) => canonicalize(a.when ?? null) === canonicalize(b.when ?? null);

export function checkFacts(lock, ctx) {
  const langs = lock.meta?.languages ?? [];
  const facts = lock.facts ?? [];
  const env = {
    lock, ctx, langs, facts,
    index: new Map(facts.map((f, i) => [f.id, i])),
    allow: { links: (lock.links ?? []).map((l) => l.url), addresses: (lock.escalation?.channels ?? []).map((c) => c.address) },
  };
  env.figures = (text, lang) => {
    const profile = loadProfile(lang);
    if (!profile || !text) return [];
    const P = prepare(text);
    const ex = extractFigures(P, { profile, terms: figureTerms(lock, lang), allow: env.allow });
    return ex.figures.map((f) => ({ kind: f.kind, canonical: f.canonical, raw: f.raw, start: ex.map[f.start], end: ex.map[f.end], P }));
  };
  // Certainty is 1.5.0 data (SPEC 31.0 field 6): before it a fact cannot say its source hedges, so the only fix is the
  // schema bump (D-092, as the taxonomy and the refusal shape).
  const v = lock.meta?.schemaVersion;
  const hasCertainty = ctx.atLeast ? ctx.atLeast('1.5.0') : true;
  const certaintyRules = hasCertainty ? [...certainty(env), ...sourceCertainty(env)]
    : ['CM-FACT-006', 'CM-FACT-007'].map((rule) => ({ rule, level: 'SKIP', pointer: '/meta/schemaVersion', detail: `not judged: the lock is schema ${v}, and ${rule} judges the certainty field of locks of schema 1.5.0 and later (D-092)` }));
  const findings = [
    ...supersession(env), ...conflicts(env), ...bound(env), ...repairs(env), ...certaintyRules, ...companions(env),
  ];
  return { findings };
}

// ---------------------------------------------------------------------------------------------------------------------
// A1. Supersession (CM-FACT-001) and conflict (CM-FACT-002).

function supersession({ facts, index }) {
  const out = [];
  const push = (pointer, detail, fix, ...fs) => out.push({ rule: 'CM-FACT-001', pointer, detail, fix: { text: fix }, criticality: criticalityOf(...fs) });
  const namedBy = new Map();
  facts.forEach((f, i) => (f.supersedes ?? []).forEach((id, k) => {
    const ptr = `/facts/${i}/supersedes/${k}`;
    if (!namedBy.has(id)) namedBy.set(id, []);
    namedBy.get(id).push(f.id);
    const j = index.get(id);
    if (j === undefined) { push(ptr, `fact ${f.id} supersedes ${id}, which is not a fact`, `Name an existing fact in supersedes${ptr ? ` at ${ptr}` : ''}, or remove the id.`, f); return; }
    const t = facts[j];
    if (t.status !== 'superseded') push(`/facts/${j}/status`, `fact ${id} is superseded by ${f.id} but its status is ${t.status}`, `Set the status of ${id} to "superseded" (entries are never deleted), or remove it from ${f.id}.supersedes.`, f, t);
    if ((t.key ?? null) !== (f.key ?? null)) push(ptr, `fact ${f.id} (key ${f.key ?? 'none'}) supersedes ${id} (key ${t.key ?? 'none'}): a fact supersedes only a fact with the same key`, `Give ${f.id} and ${id} the same key (subject and attribute), or remove the supersession.`, f, t);
    if (!sameWhen(f, t)) push(ptr, `fact ${f.id} supersedes ${id} under another switch case (when)`, `Give ${f.id} and ${id} the same when, or remove the supersession: a switch case is a variant, not a new version.`, f, t);
    const end = t.valid_to ?? t.source_version?.date;
    const start = f.valid_from ?? f.source_version?.date;
    if (end && start && !(end < start)) push(ptr, `fact ${id} (until ${end}) is not earlier than its superseder ${f.id} (from ${start})`, `Correct the dates: the superseded fact's valid_to (or source_version.date) must be earlier than ${f.id}'s valid_from (or source_version.date).`, f, t);
  }));
  facts.forEach((f, i) => {
    if (f.status !== 'superseded') return;
    const by = namedBy.get(f.id) ?? [];
    if (by.length !== 1) push(`/facts/${i}`, by.length ? `superseded fact ${f.id} is named by ${by.length} superseders (${by.join(', ')})` : `fact ${f.id} has status superseded but no fact supersedes it`,
      by.length ? `Keep ${f.id} in the supersedes list of exactly one fact.` : `Name ${f.id} in the supersedes list of the fact that replaces it, or give it back its status.`, f);
  });
  // Cycles: a supersession chain that returns to its start.
  const state = new Map();
  const reported = new Set();
  const visit = (id, path) => {
    state.set(id, 1);
    const f = facts[index.get(id)];
    for (const next of f?.supersedes ?? []) {
      if (!index.has(next)) continue;
      if (state.get(next) === 1) {
        const cyc = [...path.slice(path.indexOf(next)), next];
        const key = [...cyc].sort().join(',');
        if (!reported.has(key)) { reported.add(key); push(`/facts/${index.get(next)}/supersedes`, `supersession cycle: ${cyc.join(' -> ')}`, 'Remove one supersedes entry so the chain runs from the newest fact to the oldest and never returns.', ...cyc.map((x) => facts[index.get(x)])); }
      } else if (!state.get(next)) visit(next, [...path, next]);
    }
    state.set(id, 2);
  };
  for (const f of facts) if (!state.get(f.id)) visit(f.id, [f.id]);
  return out;
}

function conflicts({ facts, ctx }) {
  const out = [];
  const named = new Set(facts.flatMap((f) => f.supersedes ?? []));
  facts.forEach((f, i) => {
    if (f.value && !f.key && ctx.atLeast?.('1.5.0')) {
      out.push({ rule: 'CM-FACT-002', pointer: `/facts/${i}`, detail: `fact ${f.id} has a value and no key`, payload: payloadOf(f.value.type), criticality: criticalityOf(f),
        fix: { text: `Give fact ${f.id} a key naming its subject and attribute (for example induction.length), so a second value for the same thing is a conflict, not a silent disagreement.` } });
    }
  });
  const current = facts.map((f, i) => ({ f, i })).filter(({ f }) => isPublic(f) && !f.deprecated && f.status !== 'superseded' && !named.has(f.id) && f.key && f.value);
  const window = (f) => [f.valid_from ?? '0000-00-00', f.valid_to ?? '9999-99-99'];
  for (let a = 0; a < current.length; a++) {
    for (let b = a + 1; b < current.length; b++) {
      const x = current[a].f;
      const y = current[b].f;
      if (x.key !== y.key || !sameWhen(x, y) || x.value.canonical === y.value.canonical) continue;
      if (x.variant_group && x.variant_group === y.variant_group) continue;
      const [xa, xb] = window(x);
      const [ya, yb] = window(y);
      if (!(xa <= yb && ya <= xb)) continue;
      out.push({ rule: 'CM-FACT-002', pointer: `/facts/${current[b].i}`, payload: payloadOf(y.value.type), criticality: criticalityOf(x, y),
        detail: `unresolved conflict: facts ${x.id} (${x.value.canonical}) and ${y.id} (${y.value.canonical}) share key ${x.key} and are both current`,
        fix: { text: `Resolve ${x.id} against ${y.id}: list one in the other's supersedes (status superseded), give them disjoint valid_from/valid_to dates, or keep one fact with status conflict and an owner decision. Never average the values.` } });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// A3. Hash-fresh citations (CM-FACT-003).

function bound({ lock, ctx }) {
  const out = [];
  const hashes = new Map((lock.sources ?? []).map((s) => [s.id, s.sha256]));
  const walk = (v, ptr, owner) => {
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${ptr}/${i}`, owner)); return; }
    if (!v || typeof v !== 'object') return;
    if (v.provenance && Array.isArray(v.provenance.bound)) check(v, `${ptr}/provenance`);
    for (const k of Object.keys(v)) if (k !== 'provenance') walk(v[k], `${ptr}/${k}`, v);
  };
  const check = (entry, pptr) => {
    const prov = entry.provenance;
    const crit = lock.facts?.includes(entry) ? criticalityOf(entry) : undefined;
    const spans = prov.spans ?? [];
    const quoted = spans.length > 0 && spans.every((sp) => typeof sp.quote === 'string' && ctx.span(sp).ok);
    prov.bound.forEach((row, k) => {
      const at = `${pptr}/bound/${k}/sha256`;
      const name = entry.id ?? entry.key ?? pptr;
      if (!hashes.has(row.source_id)) {
        out.push({ rule: 'CM-FACT-003', pointer: `${pptr}/bound/${k}`, criticality: crit, detail: `${name}: bound row names source ${row.source_id}, which the lock does not list`,
          fix: { text: `Re-confirm ${name} against its cited sources (cm freeze --reconfirm ${name}); a bound row names a source of the lock.` } });
        return;
      }
      const now = hashes.get(row.source_id);
      if (row.sha256 === now) return;
      out.push({ rule: 'CM-FACT-003', pointer: at, criticality: crit, detail: `${name}: source ${row.source_id} is ${now.slice(0, 12)}… now, ${row.sha256.slice(0, 12)}… when the entry was confirmed`,
        fix: { text: `Source ${row.source_id} changed after ${name} was confirmed: read the cited span again, correct the entry if it changed, then run cm freeze --reconfirm ${name}.`,
          ...(quoted ? { patch: [{ op: 'replace', path: at, value: now }] } : {}) } });
    });
  };
  walk(lock, '', null);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// A2. Repairs in the cited text (CM-FACT-004, 005).

/** The cited candidate texts of a provenance (null when a span does not resolve: CM-LOCK-025 reports it). */
function citedTexts(prov, ctx) {
  const spans = prov?.spans ?? [];
  if (spans.length) {
    const out = [];
    for (const sp of spans) {
      if (!(prov.source_ids ?? []).includes(sp.source_id)) return null;
      const r = ctx.span(sp);
      if (!r.ok) return null;
      out.push(...r.candidates.map((c) => c.text));
    }
    return out;
  }
  return (prov?.source_ids ?? []).flatMap((sid) => ctx.candidates(sid).map((c) => c.text));
}

/** Facts and approved content with their figure-bearing texts: [{ entry, ptr, isFact, texts: [[ptr, lang, text]], value }]. */
function figureEntries({ lock, langs }) {
  const out = [];
  (lock.facts ?? []).forEach((f, i) => {
    const texts = langs.filter((l) => f.statement?.[l]).map((l) => [`/facts/${i}/statement/${l}`, l, f.statement[l]]);
    if (f.value) for (const l of langs) if (f.value.display?.[l]) texts.push([`/facts/${i}/value/display/${l}`, l, f.value.display[l]]);
    const value = f.value && FIGURE_TYPES.has(f.value.type) ? [`/facts/${i}/value/canonical`, `${f.value.type}|${f.value.canonical}`] : null;
    out.push({ entry: f, ptr: `/facts/${i}`, isFact: true, texts, value });
  });
  (lock.approved_content ?? []).forEach((c, i) => out.push({ entry: c, ptr: `/approved_content/${i}`, isFact: false, texts: langs.filter((l) => c.text?.[l]).map((l) => [`/approved_content/${i}/text/${l}`, l, c.text[l]]), value: null }));
  return out;
}

function repairs(env) {
  const { lock, ctx, langs } = env;
  const out = [];
  const opts = (lang) => ({ terms: figureTerms(lock, lang), allow: env.allow });
  const approved = new Set((lock.decisions ?? []).filter((d) => d.status === 'approved').map((d) => d.id));
  const scoped = new Set((lock.decisions ?? []).filter((d) => d.status === 'approved').map((d) => d.scope));
  for (const e of figureEntries(env)) {
    const prov = e.entry.provenance;
    if (!prov) continue;
    const texts = citedTexts(prov, ctx);
    if (!texts) continue;
    const corrected = new Map(); // key -> later canonical
    const traced = new Set();
    let ambiguous = null;
    for (const text of texts) for (const lang of langs) {
      for (const f of markRepairs(text, lang, opts(lang))) if (!f.repaired) traced.add(`${f.kind}|${f.canonical}`);
      for (const r of findRepairs(text, lang, opts(lang))) {
        if (r.ambiguous) { ambiguous ??= { text, r }; continue; }
        const k = `${r.earlier.kind}|${r.earlier.canonical}`;
        if (!corrected.has(k)) corrected.set(k, r.later.canonical);
      }
    }
    for (const iid of prov.interview_ids ?? []) {
      const s = ctx.answerSummary?.(iid);
      if (s) for (const lang of langs) for (const f of markRepairs(s, lang, opts(lang))) if (!f.repaired) traced.add(`${f.kind}|${f.canonical}`);
    }
    const name = e.entry.id ?? e.entry.key;
    const seen = new Set();
    const judge = (ptr, kind, canonical, raw) => {
      const k = `${kind}|${canonical}`;
      if (!corrected.has(k) || traced.has(k) || seen.has(`${ptr}|${k}`)) return;
      seen.add(`${ptr}|${k}`);
      const later = corrected.get(k);
      out.push({ rule: 'CM-FACT-004', pointer: ptr, payload: payloadOf(kind), criticality: e.isFact ? criticalityOf(e.entry) : undefined,
        detail: `${name}: figure "${raw}" (${kind} ${canonical}) traces only to a figure its source corrects to ${later}`,
        fix: { text: `The cited source corrects ${canonical} to ${later}: state ${later} in ${name} (the owner confirms), or cite a span that states ${canonical} without correcting it.` } });
    };
    for (const [ptr, lang, text] of e.texts) for (const f of env.figures(text, lang)) judge(ptr, f.kind, f.canonical, f.raw);
    if (e.value) { const [ptr, key] = e.value; const [kind, ...rest] = key.split('|'); judge(ptr, kind, rest.join('|'), rest.join('|')); }
    if (e.isFact && ambiguous && (prov.spans ?? []).length) {
      const f = e.entry;
      const excused = (f.decision_id && approved.has(f.decision_id)) || scoped.has(f.id);
      if (!excused) {
        const { r } = ambiguous;
        out.push({ rule: 'CM-FACT-005', pointer: `${e.ptr}/provenance/spans`, payload: payloadOf(r.earlier.kind), criticality: criticalityOf(f),
          detail: `${f.id}: a cited span holds an ambiguous repair ("${r.earlier.text}", ${r.marker}, "${r.later.text}" with a second claim between them) and no approved decision names the fact`,
          fix: { text: `Ask the owner which figure ${f.id} states, and record the answer as an approved decision named by the fact (decision_id).` } });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// A4. Certainty on the lock side (CM-FACT-006) and on the source side (CM-FACT-007).

/** True when `display` renders the range { lo, hi }: each bound is a figure of it (canonical, or its number). */
function holdsRange(display, range, lang, env) {
  if (!range) return false;
  const figs = env.figures(display, lang);
  const lead = (x) => /^\d+(?:\.\d+)?/.exec(String(x))?.[0];
  const has = (x) => figs.some((f) => f.canonical === x || (lead(x) !== undefined && (f.canonical === lead(x) || lead(f.canonical) === lead(x))));
  return has(range.lo) && has(range.hi);
}

function certainty(env) {
  const { facts, langs } = env;
  const out = [];
  facts.forEach((f, i) => {
    const cls = f.certainty?.class ?? 'firm';
    const push = (pointer, detail, fix) => out.push({ rule: 'CM-FACT-006', pointer, detail, fix: { text: fix }, payload: payloadOf(f.value?.type), criticality: criticalityOf(f) });
    for (const lang of langs) {
      const statement = f.statement?.[lang] ?? '';
      if (cls === 'firm') {
        for (const fig of env.figures(statement, lang)) {
          const hit = ['approximators', 'hedges'].flatMap((c) => markersIn(fig.P, lang, c, claimWindow(fig.P, fig, c, lang)))[0];
          if (hit) { push(`/facts/${i}/statement/${lang}`, `firm fact ${f.id}: "${hit.phrase}" softens the figure "${fig.raw}" in its statement`, `Either set certainty.class (and its cue) on ${f.id}, or state the figure without "${hit.phrase}".`); break; }
        }
        continue;
      }
      const list = CLASS_LIST[cls];
      const profile = loadProfile(lang);
      if (!(profile?.markers?.[list] ?? []).length) { push(`/facts/${i}/certainty`, `fact ${f.id} is ${cls}, but the ${lang} profile has no ${list} list`, `Add a ${list} list (with its corpus) to the ${lang} profile, or state ${f.id} firmly.`); continue; }
      const cue = f.certainty?.cue?.[lang];
      if (!cue) { push(`/facts/${i}/certainty`, `fact ${f.id} is ${cls} but has no cue in ${lang}`, `Set certainty.cue.${lang} to the words of the statement that make it ${cls} (a phrase of the ${list} list).`); continue; }
      if (!matchFold(statement).includes(matchFold(cue))) push(`/facts/${i}/certainty/cue/${lang}`, `fact ${f.id}: the cue "${cue}" is not in its statement`, `Make the cue the words of the statement that carry the class, or put them in the statement.`);
      const cueMarkers = markersIn(cue, lang, list).map((m) => m.phrase);
      if (!cueMarkers.length) push(`/facts/${i}/certainty/cue/${lang}`, `fact ${f.id}: the cue "${cue}" holds no phrase of the ${lang} ${list} list`, `Use a cue with a phrase of the ${list} list (references/markers.md), or change the class.`);
      if (cls === 'attributed') {
        const src = f.certainty?.attribution?.source?.[lang];
        if (!src) push(`/facts/${i}/certainty`, `attributed fact ${f.id} names no attribution.source in ${lang}`, `Set certainty.attribution.source.${lang} to who says it, as the statement names them.`);
        else if (!matchFold(statement).includes(matchFold(src))) push(`/facts/${i}/certainty/attribution/source/${lang}`, `attributed fact ${f.id}: the source "${src}" is not in its statement`, 'Name the source in the statement as the attribution gives it.');
      }
      if (f.value) {
        const display = f.value.display?.[lang] ?? '';
        const carries = markersIn(display, lang, list).some((m) => cueMarkers.includes(m.phrase));
        if (!carries && !holdsRange(display, f.certainty?.range, lang, env)) push(`/facts/${i}/value/display/${lang}`, `fact ${f.id}: the display "${display}" drops the cue's marker`, `Write the display with its marker ("${cueMarkers[0] ?? cue}") or as the range, so a model that copies it keeps the class.`);
      }
    }
  });
  return out;
}

function sourceCertainty(env) {
  const { facts, langs, ctx } = env;
  const out = [];
  facts.forEach((f, i) => {
    if ((f.certainty?.class ?? 'firm') !== 'firm' || !f.provenance) return;
    const keys = new Set();
    for (const lang of langs) {
      for (const t of [f.statement?.[lang], f.value?.display?.[lang]]) for (const fig of env.figures(t ?? '', lang)) keys.add(`${fig.kind}|${fig.canonical}`);
    }
    if (f.value && FIGURE_TYPES.has(f.value.type)) keys.add(`${f.value.type}|${f.value.canonical}`);
    if (!keys.size) return;
    const texts = citedTexts(f.provenance, ctx);
    if (!texts) return;
    for (const text of texts) for (const lang of langs) {
      for (const fig of env.figures(text, lang)) {
        if (!keys.has(`${fig.kind}|${fig.canonical}`)) continue;
        const hit = ['approximators', 'hedges', 'evidentials'].flatMap((c) => markersIn(fig.P, lang, c, claimWindow(fig.P, fig, c, lang)).map((m) => ({ ...m, c })))[0];
        if (!hit) continue;
        out.push({ rule: 'CM-FACT-007', pointer: `/facts/${i}`, payload: payloadOf(fig.kind), criticality: criticalityOf(f),
          detail: `firm fact ${f.id}: its source says "${hit.phrase}" next to "${fig.raw}" (${hit.c})`,
          fix: { text: `Set certainty.class and cue on ${f.id} to keep the source's "${hit.phrase}", or cite a span that states ${fig.canonical} firmly.` } });
        return;
      }
    }
  });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// A5. Mandatory companions (CM-FACT-008).

function companions({ facts, langs, index }) {
  const out = [];
  facts.forEach((f, i) => (f.companions ?? []).forEach((c, k) => {
    const ptr = `/facts/${i}/companions/${k}`;
    const other = c.fact === undefined ? null : facts[index.get(c.fact)] ?? null;
    const push = (pointer, detail, fix) => out.push({ rule: 'CM-FACT-008', pointer, detail, fix: { text: fix }, criticality: criticalityOf(f, other) });
    if (c.fact !== undefined) {
      if (!other) push(`${ptr}/fact`, `companion ${c.id} of ${f.id} names fact ${c.fact}, which does not exist`, `Name an existing public, current fact that states the caveat, or drop the fact reference.`);
      else if (!isPublic(other) || other.deprecated || other.status === 'superseded') push(`${ptr}/fact`, `companion ${c.id} of ${f.id} names fact ${c.fact}, which is not public and current`, `Name a public, current fact for the caveat, or anchor it in ${f.id}'s own statement.`);
    }
    for (const lang of langs) {
      const anchors = c.anchors?.[lang] ?? [];
      if (!anchors.length) { push(`${ptr}/anchors/${lang}`, `companion ${c.id} of ${f.id} has no anchor in ${lang}`, `Give companion ${c.id} at least one ${lang} anchor: a phrase of ${f.id}'s statement that shows the caveat.`); continue; }
      anchors.forEach((a, n) => {
        const inOwn = containsPhrase(f.statement?.[lang] ?? '', a);
        const inOther = other ? containsPhrase(other.statement?.[lang] ?? '', a) : false;
        if (!inOwn && !inOther) push(`${ptr}/anchors/${lang}/${n}`, `companion ${c.id} of ${f.id}: the anchor "${a}" is in neither its statement${other ? ` nor ${other.id}'s` : ''}`, `Use an anchor the statement already holds, or add the caveat's words to the statement (the owner approves).`);
      });
    }
  }));
  return out;
}
