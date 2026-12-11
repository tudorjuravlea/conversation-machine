// analytics.mjs — offline conversation analytics (SPEC 31.7; D-111, D-112; PLAN step 53). A MEASUREMENT module: no
// gate, no verify status and no dispatcher may import it, directly or through another module (CM-META-009, checked by
// `cm contract-guard`). It reads transcripts the runtime already writes and adds no telemetry.
//
//   redact(transcript, lock)          -> a copy of a transcript with every user and assistant string and every payload
//                                       string redacted to typed placeholders, before anything else reads it:
//                                       runtime placeholders ([email#1]) become typed ones; every shape of every
//                                       profile of the lock's languages, every e-mail (masked ones too), every URL or
//                                       bare domain not in `links`, and every figure of the figure parser are replaced
//                                       (<EMAIL>, <PHONE>, <URL>, <NUM>, <DATE>, <MONEY>, <TIME>; a profile shape of
//                                       another name gives <SHAPE-NAME>); then a value taken out of a user turn or an
//                                       event payload, and the local part of such an e-mail, is replaced wherever it
//                                       recurs (the echo pass). Digests and token hashes are dropped. Ids in payloads
//                                       (strings of the Id shape) and the structural fields of a turn are kept, so the
//                                       store still replays (D-208).
//   ingest({ lock, history, transcripts, retention, created })
//                                     -> { batch: { batch, created, redaction: { engine_version, profiles_sha256 },
//                                       retention: { turns_days, aggregates_days }, unknown_lock, transcripts, observed },
//                                       unknown_lock }. Each transcript's facts are noted on its raw text in memory
//                                       (observe) BEFORE it is redacted, and only those facts (ids, states, booleans)
//                                       and the redacted copy are kept: the counts are right and raw text is never
//                                       written (D-217, decreed by the owner). A transcript whose lockHash is not in
//                                       `history` (a Map hash -> lock) is counted and not stored. The batch name is the
//                                       day and the first 12 hex of the hash of its redacted transcripts, so the same
//                                       input gives the same bytes.
//   observe(lock, transcript)         -> { id, turns }: per turn the structural facts the metrics read (state, no-match,
//                                       intents and triggers fired, intent entered, slot filled, phrase hits and vetoes,
//                                       correction marker, repeat of the previous user turn; assistant route and flags).
//   storeEntries(batch)               -> [{ batch, transcript, observed }] for metrics(), the queue and the diff.
//   metrics({ lock, store, thresholds, history })
//                                     -> { metrics, per_intent, rollups } of analytics.schema.json. `store` is
//                                       [{ batch, transcript, observed }]: the counts come from the facts noted at
//                                       ingestion; an entry without them is observed now with G2's replay() under the
//                                       lock of its lockHash in `history` (else `lock`). Every metric
//                                       is { numerator, denominator, value, unit }; value is null when nothing is counted.
//   refinementQueue({ lock, store, metrics, history, thresholds })
//                                     -> [{ kind, ids, count, unit, sample_turns, proposed_action }]: colliding pairs by
//                                       count, then intents by (1 − success) × sessions, then the no-match n-gram groups
//                                       of discover.mjs (31.8). sample_turns are store pointers "<batch>/<id>#<turn>".
//   highReasons(metrics, thresholds)  -> [{ reason: high-no-match | high-rephrase | high-escalation, ids, value, threshold }]
//                                       for every rate strictly above its threshold.
//   releaseDiff({ history, store })   -> { versions: [{ version, lockHashes, transcripts, metrics, per_intent }],
//                                       diffs: [{ from, to, metrics, no_match, intents }] }: the store grouped by lock
//                                       version, each version against the previous one; an intent is matched across
//                                       versions by id, else through the newer lock's taxonomy `mappings` (31.5).
//   expiredBatch(batch, today)        -> true when the batch's `created` day is more than its turns_days before `today`.
//
// Definitions the metrics follow (SPEC 31.7's table, with the reading of D-209):
//   - an intent is ENTERED by a user turn (or a gesture) whose replayed reason is `intent:<id>`, or, in `free` with no
//     routing recogniser fired, by the first informational intent of the lock whose recogniser hits;
//   - a no-match is, in `free`, a user turn where no routing recogniser and no trigger fired and the server facts
//     selection had no topic before carry-over; at an `ask` node, a turn the repair ladder answered (a slot parse
//     failure); at any other node, an unscripted turn with nothing recognised;
//   - a session's outcome for an intent is that of its LAST entry: a flow is a success at a `goal` end, failed at an
//     `exit` end or a commit error, switched when another intent is recognised inside it, dropped when the session ends
//     inside it (leaving it any other way counts in none); an answer or content is failed when the next user turn is a
//     rephrase or a request for a person, dropped when no user turn follows, else a success; a closing is a success;
//   - a rephrase is a next user turn whose token set (after the match fold) has a Jaccard of at least 0.6 with the
//     turn, or that holds a correction marker (31.2).
import { readFileSync } from 'node:fs';
import { canonicalBytes, sha256 } from './canonical.mjs';
import { loadProfile, prepare, matchFold, lastIsQuestion } from './text.mjs';
import { shapeMatches } from './shapes.mjs';
import { findLinks, isAllowedLink } from './links.mjs';
import { extractFigures } from './figures.mjs';
import { replay } from './replay.mjs';
import { matchRecogniser, foldsFor } from './recognise.mjs';
import { selectFacts, contentText } from './facts.mjs';
import { nodeAt } from './policy.mjs';
import { handlerFor } from './transition.mjs';
import { markersIn, stopWords } from './markers.mjs';
import { levels, intentPath } from './taxonomy.mjs';
import { ngrams } from './discover.mjs';

export const ENGINE_VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
export const DEFAULT_THRESHOLDS = Object.freeze({ no_match_after: 0.2, rephrase: 0.15, escalation: 0.3 });
export const DEFAULT_RETENTION = Object.freeze({ turns_days: 30, aggregates_days: 365 });
export const REPHRASE_JACCARD = 0.6;

const ID = /^[a-z][a-z0-9_.-]{0,63}$/;
const TYPED = /<(?:EMAIL|PHONE|URL|NUM|DATE|MONEY|TIME|NAME|TEXT|VALUE|[A-Z][A-Z0-9_-]{0,30})>/g;
const FIGURE = { money: '<MONEY>', time: '<TIME>', date: '<DATE>', number: '<NUM>', percent: '<NUM>', duration: '<NUM>' };
const FIELD_KIND = { email: '<EMAIL>', phone: '<PHONE>', name: '<NAME>', free_text: '<TEXT>' };
const round4 = (x) => Math.round(x * 1e4) / 1e4;
const metric = (numerator, denominator, unit) => ({ numerator, denominator, value: denominator ? round4(numerator / denominator) : null, unit });

export const UNITS = Object.freeze({
  no_match: 'user turns ÷ user turns',
  fallback: 'assistant turns ÷ assistant turns',
  collision: 'matched user turns ÷ matched user turns',
  veto: 'user turns ÷ user turns where a phrase of the intent matched',
  entered: 'sessions ÷ sessions that entered the intent',
  rephrase: 'matched user turns ÷ matched user turns',
  sessions: 'sessions ÷ sessions',
});

// ---------------------------------------------------------------------------------------------------------------------
// Redaction (D-112)

/** The typed placeholder of a runtime placeholder name: a privacy field's kind, else the shape's name. */
function typedFor(name, lock) {
  const f = (lock?.privacy?.fields ?? []).find((x) => x.id === name);
  return FIELD_KIND[f?.kind ?? name] ?? '<VALUE>';
}

const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The redaction context of a lock: the profiles of its languages, its link allow-list and the profiles' hash. */
function contextOf(lock) {
  const langs = [...new Set(lock?.meta?.languages ?? [])].sort();
  const profiles = langs.map((l) => [l, loadProfile(l)]).filter(([, p]) => p);
  return { lock, profiles, links: (lock?.links ?? []).map((l) => l.url), langs };
}

/** sha256 of the profiles the lock's languages resolve to, in language order. */
export function profilesHash(lock) {
  return sha256(canonicalBytes(contextOf(lock).profiles.map(([lang, p]) => ({ lang, sha256: sha256(canonicalBytes(p)) }))));
}

/** One string: { text, removed: [{ raw, ph }] }. Spans are taken in a fixed order and never overlap. */
function redactString(raw, ctx) {
  const s = prepare(raw);
  const spans = [];
  const add = (start, end, ph) => { if (end > start && !spans.some((x) => start < x.end && end > x.start)) spans.push({ start, end, ph }); };
  for (const m of s.matchAll(/\[([a-z][a-z0-9_.-]{0,63})#\d+\]/g)) add(m.index, m.index + m[0].length, typedFor(m[1], ctx.lock));
  for (const m of s.matchAll(TYPED)) add(m.index, m.index + m[0].length, null);
  for (const [lang, profile] of ctx.profiles) {
    const links = findLinks(s, profile);
    // A spelled-out address ("jane dot doe at example dot com"): the link finder reads the local part from its last
    // word, so the words joined to it by a spoken dot go too (M6-EVAL E6-17).
    const dots = (profile.linkWords?.dot ?? ['dot']).map((d) => d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const spelled = new RegExp(`(?:[\\p{L}\\p{N}._%+-]+\\s+(?:${dots})\\s+)+$`, 'iu');
    for (const l of links) if (l.kind === 'email') add(l.start - (spelled.exec(s.slice(0, l.start))?.[0].length ?? 0), l.end, '<EMAIL>');
    for (const l of links) if (l.kind !== 'email' && isAllowedLink(l, { links: ctx.links })) add(l.start, l.end, null);
    for (const h of shapeMatches(s, profile, Object.keys(profile.shapes ?? {}))) add(h.start, h.end, h.shape === 'email' ? '<EMAIL>' : h.shape === 'phone' ? '<PHONE>' : `<${h.shape.toUpperCase()}>`);
    for (const l of links) if (l.kind !== 'email') add(l.start, l.end, '<URL>');
    const fmt = ctx.lock?.style?.per_language?.[lang]?.number_format;
    const { figures, map } = extractFigures(s, { profile, allow: { links: ctx.links }, ...(fmt ? { numberFormat: fmt } : {}) });
    // A figure inside a word ("hunter2", "BE71") takes the whole word (E6-17): its letters are part of the value.
    const word = (a, b) => { while (a > 0 && /[\p{L}\p{N}_]/u.test(s[a - 1])) a--; while (b < s.length && /[\p{L}\p{N}_]/u.test(s[b])) b++; return [a, b]; };
    for (const f of figures) add(...word(map[f.start], map[f.end]), FIGURE[f.kind] ?? '<NUM>');
  }
  spans.sort((a, b) => a.start - b.start);
  let out = '';
  let at = 0;
  const removed = [];
  for (const x of spans) {
    out += s.slice(at, x.start) + (x.ph ?? s.slice(x.start, x.end));
    if (x.ph && !/^\[|^</.test(s.slice(x.start, x.end))) removed.push({ raw: s.slice(x.start, x.end), ph: x.ph });
    at = x.end;
  }
  return { text: out + s.slice(at), removed };
}

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The echo list of the removed values: each value, and the local part of an e-mail (3 characters or more). */
function echoList(removed) {
  const out = new Map();
  for (const { raw, ph } of removed) {
    if (raw.trim().length >= 4) out.set(raw.trim().toLowerCase(), ph);
    const at = raw.indexOf('@');
    if (ph === '<EMAIL>' && at >= 3) out.set(raw.slice(0, at).trim().toLowerCase(), ph);
  }
  return [...out].sort((a, b) => b[0].length - a[0].length || (a[0] < b[0] ? -1 : 1));
}

function applyEcho(s, echoes) {
  let out = s;
  for (const [value, ph] of echoes) out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}._%+-])${escRe(value)}(?![\\p{L}\\p{N}_-])`, 'giu'), ph);
  return out;
}

/** Walk one turn, calling fn(string, fromUser) on every string that is not structural; drop digests and token hashes. */
function walkTurn(turn, fn) {
  const R = (s, u = false) => (typeof s === 'string' ? fn(s, u) : s);
  const F = (v, u = false) => {
    if (typeof v === 'string') return ID.test(v) ? v : fn(v, u);
    if (Array.isArray(v)) return v.map((x) => F(x, u));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'digest' && k !== 'tokenHash').map(([k, x]) => [k, F(x, u)]));
    return v;
  };
  const t = { ...turn };
  if (t.role === 'user') {
    t.text = R(t.text, true);
    if (t.redacted) t.redacted = t.redacted.map((r) => (r.field !== undefined ? { field: r.field } : { shape: r.shape }));
  } else if (t.role === 'assistant') {
    t.text = R(t.text);
    t.guard = (t.guard ?? []).map((g) => ({ kind: g.kind, original: R(g.original), replacedWith: R(g.replacedWith) }));
    t.components = (t.components ?? []).map((c) => ({
      ...c, input: F(c.input), props: F(c.props), a11y: { ...c.a11y, label: R(c.a11y?.label) },
      actions: (c.actions ?? []).map((a) => ({ id: a.id, label: R(a.label) })),
    }));
    t.toolCalls = (t.toolCalls ?? []).map((c) => ({ ...c, input: F(c.input), ...('output' in c ? { output: F(c.output) } : {}), ...(c.error !== undefined ? { error: R(c.error) } : {}) }));
  } else {
    delete t.tokenHash;
    if (t.payload !== undefined) t.payload = F(t.payload, true);
    if (t.record !== undefined) t.record = F(t.record, true);
    if (t.kind === 'state') t.reason = R(t.reason);
    if (t.redacted) t.redacted = t.redacted.map((r) => ({ field: r.field, placeholder: fn(r.placeholder, false) }));
  }
  return t;
}

export function redact(transcript, lock) {
  const ctx = contextOf(lock);
  const removed = [];
  const first = transcript.turns.map((turn) => walkTurn(turn, (s, fromUser) => {
    const r = redactString(s, ctx);
    if (fromUser) removed.push(...r.removed);
    return r.text;
  }));
  const echoes = echoList(removed);
  const turns = echoes.length ? first.map((turn) => walkTurn(turn, (s) => applyEcho(s, echoes))) : first;
  // A user turn's redaction entries keep their field or shape; the span now points at the typed placeholder in the
  // redacted text (the whole text when none is found), so replay still reads a privacy-field value from it.
  for (const t of turns) {
    if (t.role !== 'user' || !t.redacted) continue;
    let from = 0;
    t.redacted = t.redacted.map((r) => {
      const ph = typedFor(r.field ?? r.shape, lock);
      const at = t.text.indexOf(ph, from);
      if (at < 0) return { ...r, span: [0, t.text.length] };
      from = at + ph.length;
      return { ...r, span: [at, at + ph.length] };
    });
  }
  return { ...structuredClone(transcript), turns };
}

export function ingest({ lock, history, transcripts = [], retention, created } = {}) {
  const day = created ?? localDay();
  const ret = { ...DEFAULT_RETENTION, ...(retention ?? {}) };
  const kept = [];
  const observed = [];
  const used = new Map();
  let unknown = 0;
  for (const t of transcripts) {
    const l = history?.get(t.lockHash) ?? null;
    if (!l) { unknown++; continue; }
    used.set(t.lockHash, l);
    // The facts are noted on the raw transcript, in memory, before it is redacted; only they and the redacted copy are
    // kept (D-217, decreed by the owner).
    observed.push(observe(l, t));
    kept.push(redact(t, l));
  }
  const langLock = { meta: { languages: [...new Set([lock, ...used.values()].flatMap((l) => l?.meta?.languages ?? []))] } };
  const name = `${day}-${sha256(canonicalBytes(kept)).slice(0, 12)}`;
  return {
    batch: { batch: name, created: day, redaction: { engine_version: ENGINE_VERSION, profiles_sha256: profilesHash(langLock) }, retention: ret, unknown_lock: unknown, transcripts: kept, observed },
    unknown_lock: unknown,
  };
}

/** A batch's store entries, [{ batch, transcript, observed }], the transcript redacted and its facts noted at ingestion. */
export function storeEntries(batch) {
  const noted = new Map((batch?.observed ?? []).map((o) => [o.id, o]));
  return (batch?.transcripts ?? []).map((transcript) => ({ batch: batch.batch, transcript, observed: noted.get(transcript.id) }));
}

export function expiredBatch(batch, today = localDay()) {
  const days = batch?.retention?.turns_days ?? DEFAULT_RETENTION.turns_days;
  const c = Date.parse(`${batch?.created}T00:00:00Z`);
  const t = Date.parse(`${today}T00:00:00Z`);
  if (!Number.isFinite(c) || !Number.isFinite(t)) return false;
  return (t - c) / 86400000 > days;
}

// ---------------------------------------------------------------------------------------------------------------------
// Re-derivation: one session record per transcript

const tokens = (text, lock, lang) => new Set(matchFold(text, foldsFor(lock, lang)).split(/[^\p{L}\p{N}<>_]+/u).filter(Boolean));
function jaccard(a, b) {
  if (!a.size && !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

function fallbackKeys(lock) {
  return [lock.repair?.fallback, lock.scope?.off_topic?.content_ref, ...(lock.facts ?? []).map((f) => f.gap_handling?.content_ref)].filter(Boolean);
}

function informationalHit(lock, text, lang) {
  const folds = foldsFor(lock, lang);
  const i = (lock.intents ?? []).find((x) => x.kind === 'informational' && !x.deprecated && x.recogniser && matchRecogniser(x.recogniser, text, lang, folds).hit);
  return i ? i.id : null;
}

const hitOf = (h) => ({ kind: h.kind, id: h.id, ...(h.intentKind ? { intentKind: h.intentKind } : {}), ...(h.triggerKind ? { triggerKind: h.triggerKind } : {}) });

/**
 * The facts of one transcript, noted on its RAW text in memory at ingestion, before redaction (D-210, decreed by the
 * owner): per user turn the state, whether anything was understood (no-match), which intents and triggers fired, the
 * intent entered, whether an ask node's slot was filled, the phrase hits and vetoes per intent, a correction marker and
 * whether it repeats the previous user turn (Jaccard); per assistant turn the route and booleans; per event its kind,
 * result and any intent entered. Ids, states and booleans only: no text, no value. The batch stores these beside the
 * redacted transcript, so the counts are right and raw text is never written.
 */
export function observe(lock, transcript) {
  const r = replay(lock, transcript);
  const fbKeys = fallbackKeys(lock);
  const fbTexts = (lang) => fbKeys.map((k) => contentText(lock, k, lang)).filter(Boolean);
  const cards = new Set((lock.components ?? []).filter((c) => c.kind === 'handoff_card').map((c) => c.id));
  const switches = transcript.session.switches ?? {};
  let prevUser = null;
  const turns = transcript.turns.map((turn, i) => {
    const rt = r.turns[i];
    const after = rt.ctx.state;
    if (turn.role === 'user') {
      const p = rt.ctx.pending;
      const lang = turn.language ?? rt.ctx.language;
      const state = rt.state ?? 'free';
      const recognised = (p.recognised ?? []).map(hitOf);
      const reason = String(p.reason ?? '');
      let entered = reason.startsWith('intent:') ? reason.slice(7) : null;
      if (!entered && state === 'free' && !recognised.length) entered = informationalHit(lock, turn.text, lang);
      const at = nodeAt(lock, state);
      let noMatch;
      if (state === 'free') {
        noMatch = !recognised.length && !reason.startsWith('intent:')
          && selectFacts(lock, { userText: turn.text, state: 'free', previousTopics: [], language: lang, date: turn.at.slice(0, 10), switches }).topics.length === 0;
      } else if (at?.node.kind === 'ask') noMatch = reason.startsWith('repair:');
      else noMatch = !recognised.length && reason === 'unscripted';
      const folds = foldsFor(lock, lang);
      const phrase = [];
      const vetoed = [];
      for (const it of lock.intents ?? []) {
        if (!it.recogniser) continue;
        const m = matchRecogniser(it.recogniser, turn.text, lang, folds);
        if (m.hit || m.negated) phrase.push(it.id);
        if (!m.hit && m.negated) vetoed.push(it.id);
      }
      const similar = prevUser !== null && jaccard(tokens(prevUser.text, lock, prevUser.lang), tokens(turn.text, lock, lang)) >= REPHRASE_JACCARD;
      prevUser = { text: turn.text, lang };
      return { i, role: 'user', state, after, lang, recognised, entered, noMatch,
        slotFilled: at?.node.kind === 'ask' ? !reason.startsWith('repair:') && rt.ctx.slots?.[at.node.slot] !== undefined : null,
        handoffRequest: recognised.some((h) => h.kind === 'trigger' && h.triggerKind === 'user-request'),
        phrase, vetoed, correction: markersIn(turn.text, lang, 'corrections').length > 0, similarToPrevious: similar };
    }
    if (turn.role === 'assistant') {
      const profile = loadProfile(turn.language);
      const comps = turn.components ?? [];
      return { i, role: 'assistant', state: after, after, route: turn.route,
        question: Boolean(profile) && lastIsQuestion(turn.text, profile), actions: comps.some((c) => (c.actions ?? []).length > 0),
        closing: Boolean(turn.closing),
        fallback: turn.fallback === 'approved' || turn.contentKeys.some((k) => fbKeys.includes(k)) || fbTexts(turn.language).some((x) => turn.text.includes(x)),
        offer: comps.some((c) => cards.has(c.component)) || nodeAt(lock, after)?.node.kind === 'handoff' };
    }
    const reason = String(rt.ctx.pending?.reason ?? '');
    return { i, role: 'event', kind: turn.kind, after, ...(turn.result !== undefined ? { result: turn.result } : {}),
      entered: turn.kind === 'gesture' && reason.startsWith('intent:') ? reason.slice(7) : null };
  });
  return { id: transcript.id, turns };
}

/** A rephrase of `from` (a user turn or a gesture entry): the next user turn repeats it, or holds a correction marker. */
function isRephrase(from, next) {
  if (!next) return false;
  return next.correction || (from.role === 'user' && next.similarToPrevious);
}

/** One session record: the facts noted at ingestion (or, for a transcript given without them, noted now), and the
 * stored (redacted) text of each user turn for the no-match n-grams. */
function session(lock, transcript, batch, observed) {
  const facts = observed ?? observe(lock, transcript);
  const turns = facts.turns.map((x) => (x.role === 'user' ? { ...x, text: transcript.turns[x.i]?.text ?? '' } : x));
  return { batch, id: transcript.id, lock, switches: transcript.session?.switches ?? {}, turns, handoff: turns.some((x) => x.role === 'event' && x.kind === 'handoff') };
}

function outcome(s, k, intentId) {
  const { lock, turns } = s;
  const h = handlerFor(lock, (lock.intents ?? []).find((x) => x.id === intentId), s.switches);
  if (h?.kind === 'flow') {
    const inFlow = (st) => String(st).startsWith(`${h.flow}/`);
    for (let j = k; j < turns.length; j++) {
      const x = turns[j];
      if (j > k && x.role === 'user' && inFlow(x.state) && x.recognised.some((y) => y.kind === 'intent' && y.id !== intentId)) return 'switched';
      if (x.role === 'event' && x.kind === 'commit' && x.result === 'error') return 'failed';
      const at = nodeAt(lock, x.after);
      if (inFlow(x.after) && at?.node.kind === 'end') return at.node.outcome === 'goal' ? 'success' : at.node.outcome === 'exit' ? 'failed' : null;
      if (!inFlow(x.after)) return null;
    }
    return 'dropped';
  }
  if (h?.kind === 'close') return 'success';
  const next = turns.slice(k + 1).find((x) => x.role === 'user');
  if (!next) return 'dropped';
  if (isRephrase(turns[k], next) || next.handoffRequest) return 'failed';
  return 'success';
}

function sessionsOf({ lock, store = [], history }) {
  const seen = new Set();
  const out = [];
  for (const { batch, transcript, observed } of store) {
    if (seen.has(transcript.id)) continue;
    seen.add(transcript.id);
    const l = history?.get(transcript.lockHash) ?? lock;
    if (l) out.push(session(l, transcript, batch, observed));
  }
  return out;
}

const pointer = (s, i) => `${s.batch}/${s.id}#${i}`;

/** Everything the report, the queue and the diff need, from the session records. */
function derive(sessions, lock) {
  const ids = [];
  const addId = (id) => { if (!ids.includes(id)) ids.push(id); };
  for (const l of [lock, ...sessions.map((s) => s.lock)]) for (const i of l?.intents ?? []) if (!i.deprecated) addId(i.id);
  const per = new Map(ids.map((id) => [id, { veto: [0, 0], esc: [0, 0], reph: [0, 0], out: { sessions: 0, success: 0, failed: 0, switched: 0, dropped: 0 }, lost: [] }]));
  const noMatch = new Map();
  const fallback = [0, 0];
  const collision = [0, 0];
  const pairs = new Map();
  const first = {};
  const dominant = {};
  const nmTurns = [];
  let contained = 0;
  let abandoned = 0;
  for (const s of sessions) {
    const users = s.turns.filter((x) => x.role === 'user');
    const entries = [];
    for (const x of s.turns) {
      if (x.role === 'assistant') { fallback[1]++; if (x.fallback) fallback[0]++; continue; }
      if (x.role === 'event') { if (x.entered) entries.push({ id: x.entered, k: s.turns.indexOf(x) }); continue; }
      const nm = noMatch.get(x.state) ?? [0, 0];
      nm[1]++;
      if (x.noMatch) { nm[0]++; nmTurns.push({ pointer: pointer(s, x.i), text: x.text, lang: x.lang }); }
      noMatch.set(x.state, nm);
      if (x.recognised.length) {
        collision[1]++;
        if (x.recognised.length >= 2) {
          collision[0]++;
          const rid = [...new Set(x.recognised.map((h) => h.id))].sort();
          for (let a = 0; a < rid.length; a++) for (let b = a + 1; b < rid.length; b++) {
            const key = `${rid[a]}\u0000${rid[b]}`;
            const e = pairs.get(key) ?? { ids: [rid[a], rid[b]], count: 0, samples: [] };
            e.count++;
            if (e.samples.length < 5) e.samples.push(pointer(s, x.i));
            pairs.set(key, e);
          }
        }
      }
      for (const id of x.phrase) if (per.has(id)) per.get(id).veto[1]++;
      for (const id of x.vetoed) if (per.has(id)) per.get(id).veto[0]++;
      if (x.entered) {
        entries.push({ id: x.entered, k: s.turns.indexOf(x) });
        if (per.has(x.entered)) {
          const p = per.get(x.entered);
          p.reph[1]++;
          const next = users[users.indexOf(x) + 1];
          if (isRephrase(x, next)) p.reph[0]++;
        }
      }
    }
    entries.sort((a, b) => a.k - b.k);
    if (entries.length) {
      first[entries[0].id] = (first[entries[0].id] ?? 0) + 1;
      const n = new Map();
      for (const e of entries) n.set(e.id, (n.get(e.id) ?? 0) + 1);
      let best = null;
      for (const [id, c] of n) if (best === null || c > n.get(best)) best = id;
      dominant[best] = (dominant[best] ?? 0) + 1;
    }
    for (const id of new Set(entries.map((e) => e.id))) {
      const p = per.get(id);
      if (!p) continue;
      const mine = entries.filter((e) => e.id === id);
      const last = mine[mine.length - 1];
      const o = outcome(s, last.k, id);
      p.out.sessions++;
      if (o) p.out[o]++;
      if (o !== 'success') p.lost.push(pointer(s, s.turns[last.k].i));
      p.esc[1]++;
      if (s.turns.slice(mine[0].k).some((x) => (x.role === 'assistant' && x.offer) || (x.role === 'event' && x.kind === 'handoff'))) p.esc[0]++;
    }
    if (!s.handoff) contained++;
    const lastTurn = s.turns[s.turns.length - 1];
    if (lastTurn?.role === 'assistant' && (lastTurn.question || lastTurn.actions) && !lastTurn.closing && nodeAt(s.lock, lastTurn.after)?.node.kind !== 'end') abandoned++;
  }
  const n = sessions.length;
  const per_intent = ids.map((id) => {
    const p = per.get(id);
    return { intent: id, veto: metric(...p.veto, UNITS.veto), outcomes: p.out, escalation: metric(...p.esc, UNITS.entered), rephrase_after_match: metric(...p.reph, UNITS.rephrase) };
  });
  const metrics = {
    no_match: Object.fromEntries([...noMatch].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => [k, metric(...v, UNITS.no_match)])),
    fallback: metric(...fallback, UNITS.fallback),
    collision: metric(...collision, UNITS.collision),
    containment: metric(contained, n, UNITS.sessions),
    abandonment: metric(abandoned, n, UNITS.sessions),
    first_intent: first,
    dominant_intent: dominant,
  };
  return { metrics, per_intent, pairs: [...pairs.values()], lost: new Map(ids.map((id) => [id, per.get(id).lost])), nmTurns };
}

const ROLLUP_METRICS = [
  ['veto', (r) => r.veto],
  ['escalation', (r) => r.escalation],
  ['rephrase_after_match', (r) => r.rephrase_after_match],
  ['success', (r) => metric(r.outcomes.success, r.outcomes.sessions, UNITS.entered)],
];

function rollups(per_intent, sessions, lock) {
  const pathOf = (id) => {
    for (const l of [lock, ...sessions.map((s) => s.lock)]) { const p = intentPath(l, id); if (p) return p; }
    return null;
  };
  const groups = new Map();
  for (const r of per_intent) {
    const lv = levels(pathOf(r.intent));
    for (const [level, path] of [['l0', lv.l0], ['l1', lv.l1]]) {
      if (!path) continue;
      const key = `${level}\u0000${path}`;
      if (!groups.has(key)) groups.set(key, { level, path, rows: [] });
      groups.get(key).rows.push(r);
    }
  }
  const out = [];
  for (const g of [...groups.values()].sort((a, b) => (a.level < b.level ? -1 : a.level > b.level ? 1 : a.path < b.path ? -1 : 1))) {
    for (const [name, get] of ROLLUP_METRICS) {
      const ms = g.rows.map(get);
      const num = ms.reduce((a, m) => a + m.numerator, 0);
      const den = ms.reduce((a, m) => a + m.denominator, 0);
      const vals = ms.filter((m) => m.denominator).map((m) => m.numerator / m.denominator);
      out.push({ path: g.path, level: g.level, metric: name, micro: metric(num, den, ms[0].unit), macro: vals.length ? round4(vals.reduce((a, b) => a + b, 0) / vals.length) : null });
    }
  }
  return out;
}

export function metrics({ lock, store = [], thresholds, history } = {}) {
  const sessions = sessionsOf({ lock, store, history });
  const d = derive(sessions, lock);
  return { metrics: d.metrics, per_intent: d.per_intent, rollups: rollups(d.per_intent, sessions, lock) };
}

export function highReasons(m, thresholds = DEFAULT_THRESHOLDS) {
  const t = { ...DEFAULT_THRESHOLDS, ...(thresholds ?? {}) };
  const out = [];
  for (const [state, x] of Object.entries(m?.metrics?.no_match ?? {})) if (x.value !== null && x.value > t.no_match_after) out.push({ reason: 'high-no-match', ids: [state], value: x.value, threshold: t.no_match_after });
  for (const r of m?.per_intent ?? []) if (r.rephrase_after_match.value !== null && r.rephrase_after_match.value > t.rephrase) out.push({ reason: 'high-rephrase', ids: [r.intent], value: r.rephrase_after_match.value, threshold: t.rephrase });
  for (const r of m?.per_intent ?? []) if (r.escalation.value !== null && r.escalation.value > t.escalation) out.push({ reason: 'high-escalation', ids: [r.intent], value: r.escalation.value, threshold: t.escalation });
  return out;
}

export function refinementQueue({ lock, store = [], metrics: m, history, thresholds } = {}) {
  const t = { ...DEFAULT_THRESHOLDS, ...(thresholds ?? {}) };
  const sessions = sessionsOf({ lock, store, history });
  const d = derive(sessions, lock);
  const per = m?.per_intent ?? d.per_intent;
  const byId = (a, b) => (a.ids.join('\u0000') < b.ids.join('\u0000') ? -1 : 1);
  const collisions = d.pairs.map((p) => ({ kind: 'collision', ids: p.ids, count: p.count, unit: 'matched user turns', sample_turns: p.samples, proposed_action: 'add-must-not-match' }))
    .sort((a, b) => b.count - a.count || byId(a, b));
  const handlerOf = (id) => {
    for (const l of [lock, ...sessions.map((s) => s.lock)]) { const i = (l?.intents ?? []).find((x) => x.id === id); if (i) return i.handler?.kind ?? null; }
    return null;
  };
  const intents = per.map((r) => ({ r, lost: r.outcomes.sessions - r.outcomes.success })).filter((x) => x.lost > 0).map(({ r, lost }) => ({
    kind: 'intent', ids: [r.intent], count: lost, unit: 'sessions', sample_turns: (d.lost.get(r.intent) ?? []).slice(0, 5),
    proposed_action: r.rephrase_after_match.value !== null && r.rephrase_after_match.value > t.rephrase ? 'add-must-not-match' : handlerOf(r.intent) === 'flow' ? 'split' : 'rewrite-answer',
  })).sort((a, b) => b.count - a.count || byId(a, b));
  const lang = lock?.meta?.defaultLanguage ?? 'en';
  const g = ngrams({ turns: d.nmTurns, lang, stopWords: stopWords(lang) }) ?? {};
  const grams = [];
  for (const n of [3, 2, 1]) for (const x of g[n] ?? []) grams.push({ n, kind: 'no-match', ids: [x.gram], count: x.count, unit: 'no-match user turns', sample_turns: (x.samples ?? []).slice(0, 5), proposed_action: 'add-phrase' });
  grams.sort((a, b) => b.count - a.count || b.n - a.n || byId(a, b));
  return [...collisions, ...intents, ...grams.map(({ n, ...row }) => row)];
}

// ---------------------------------------------------------------------------------------------------------------------
// Release diff

const semverKey = (v) => String(v).split('.').map((x) => Number(x));
const bySemver = (a, b) => { const x = semverKey(a); const y = semverKey(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
const change = (from, to) => ({ from, to, delta: from === null || to === null ? null : round4(to - from) });
const pooled = (ms) => { const den = ms.reduce((a, m) => a + m.denominator, 0); return den ? ms.reduce((a, m) => a + m.numerator, 0) / den : null; };

export function releaseDiff({ history, store = [] } = {}) {
  const groups = new Map();
  for (const e of store) {
    const l = history?.get(e.transcript.lockHash);
    if (!l) continue;
    const v = l.meta.version;
    if (!groups.has(v)) groups.set(v, { version: v, lock: l, hashes: new Set(), store: [] });
    const g = groups.get(v);
    g.hashes.add(e.transcript.lockHash);
    g.store.push(e);
  }
  const versions = [...groups.values()].sort((a, b) => bySemver(a.version, b.version)).map((g) => {
    const m = metrics({ lock: g.lock, store: g.store, history });
    return { version: g.version, lock: g.lock, lockHashes: [...g.hashes].sort(), transcripts: new Set(g.store.map((e) => e.transcript.id)).size, metrics: m.metrics, per_intent: m.per_intent };
  });
  const diffs = [];
  for (let k = 1; k < versions.length; k++) {
    const prev = versions[k - 1];
    const cur = versions[k];
    const top = {};
    for (const name of ['fallback', 'collision', 'containment', 'abandonment']) top[name] = change(prev.metrics[name].value, cur.metrics[name].value);
    const states = [...new Set([...Object.keys(prev.metrics.no_match), ...Object.keys(cur.metrics.no_match)])].sort();
    const no_match = Object.fromEntries(states.map((st) => [st, change(prev.metrics.no_match[st]?.value ?? null, cur.metrics.no_match[st]?.value ?? null)]));
    const maps = cur.lock.intent_taxonomy?.mappings ?? [];
    const intents = cur.per_intent.map((r) => {
      const same = prev.per_intent.find((x) => x.intent === r.intent && x.outcomes.sessions + x.veto.denominator + x.rephrase_after_match.denominator > 0);
      const mapped = maps.filter((mp) => (mp.to ?? []).includes(r.intent) && prev.per_intent.some((x) => x.intent === mp.from));
      const previous = same ? [r.intent] : [...new Set(mapped.map((mp) => mp.from))].sort();
      const relation = same ? 'same' : mapped[0]?.relation ?? null;
      const old = prev.per_intent.filter((x) => previous.includes(x.intent));
      const rows = {};
      for (const [name, get] of ROLLUP_METRICS) {
        const now = get(r);
        rows[name] = change(old.length ? (pooled(old.map(get)) === null ? null : round4(pooled(old.map(get)))) : null, now.value);
      }
      return { intent: r.intent, previous, relation, metrics: rows };
    });
    diffs.push({ from: prev.version, to: cur.version, metrics: top, no_match, intents });
  }
  return { diffVersion: '1.0.0', versions: versions.map(({ lock, ...v }) => v), diffs };
}
