// certainty.mjs — certainty, companions and phones at the wire and in G2 (SPEC 31.1 A4 to A7; D-097 to D-100). Built by
// PLAN step 54 on the signatures step 42 wrote. Pure; the runtime copies it (generate.mjs) so the wire guard and G2 run
// one code (16.5).
//
//   certaintyClass(fact)                 -> 'firm' | 'approximate' | 'hedged' | 'attributed': a fact's class; an absent
//                                           `certainty` is `firm` (31.0 field 6).
//   attributionContext(lock, turns, lang, switches, current)
//                                        -> actx: what licenses the figures and phones of the assistant turn `current`
//                                           ({ toolCalls, contentKeys, at, modelProps? }) after the earlier `turns`, built
//                                           as licence.mjs builds the figure licence (13.4): the facts_lookup rows of this
//                                           turn and of the previous assistant turn, each figure tied to its fact and call;
//                                           the other licences (a lock tool's figures, approved content shown so far, user
//                                           figures of a kind the bot declares no data for), which are `firm`; the phones
//                                           of phone facts in those rows and of approved content shown; and the strings a
//                                           quotation may come from (CM-GROUND-019).
//   analyseText(text, actx)              -> { F, sentences: [{ start, end, text }], figures: [{ raw, kind, canonical,
//                                           value, start, end, sentence, candidates: { facts, entries, other, contentKeys,
//                                           toolCalls, user } }] }: the figures of `text` (phone tokens blanked first,
//                                           links.mjs) and their licensing candidates; offsets are into F, the folded text
//                                           figures.mjs works on, and `sentence` indexes `sentences` (also on F).
//                                           `facts` are the licensing facts in lock order; `other` is true when a source
//                                           that is not a fact licenses the figure (it is then judged firm, 31.1 A7).
//   judgeSentence({ sentence, figures, candidates, lang, turnText? })
//                                        -> [{ rule, level, figure, detail, facts }] the CM-GROUND-015, 016, 017 and 018
//                                           verdicts on one sentence of model text, given each figure (offsets into
//                                           `sentence`) and its candidates ({ facts, other }). `turnText` is the text in
//                                           which CM-GROUND-018 looks for anchors (the sentence when absent).
//   guardSentence({ sentence, figures, candidates, lang, turnText? })
//                                        -> { kind: 'certainty' | 'omission', replacedWith } | null: the wire guard's
//                                           replacement for a sentence that would fail CM-GROUND-015 (certainty) or 018
//                                           (omission): the statement, in `lang`, of the failing figure's candidate the
//                                           sentence is about (its labels, then shared words, then lock order; 1.8.1,
//                                           E6-08), followed by the statement of each companion fact whose anchor the
//                                           statement lacks (E6-07) (D-099). 016 and 017 are never guarded (a softened or
//                                           attributed figure is not the harmful direction; G2 still judges them).
//   guardCertainty(text, actx, { before? }) -> { text, guard }: guardSentence on each sentence of `text` (guard.mjs
//                                           segments), each with the text said before it as its `turnText` context.
//   guardPhones(text, actx, pointer)     -> { text, guard }: every phone token of `text` that would fail CM-GROUND-020
//                                           becomes `pointer` (label.link_pointer), logged as `kind: phone`.
//   phoneLicensed(value, actx)           -> boolean: a phone value (digits and a leading "+") is licensed.
//   quoteFound(inner, actx)              -> boolean: a quotation's inner text is a substring (match fold) of a string the
//                                           session gave or said (CM-GROUND-019).
// The claim windows are markers.mjs claimWindow (D-097, D-136): approximators 3 word tokens before the figure and 2
// after it, inside its sentence; hedges, evidentials and boosters the sentence. A figure whose candidates include a firm
// fact or another source is judged firm (D-097).
import { loadProfile, matchFold, containsPhrase, findPhrase, sentences } from './text.mjs';
import { extractFigures, hasLabel } from './figures.mjs';
import { findPhones, blankPhones } from './links.mjs';
import { markersIn, claimWindow, quotedSpans } from './markers.mjs';
import { factsLookup, serverRows, contentText } from './facts.mjs';
import { toolLicence, declaredKinds, allowOf, FIGURE_KINDS } from './licence.mjs';
import { figureTerms } from './terms.mjs';
import { startView, viewAfter, viewDate } from './presets.mjs';
import { segments } from './guard.mjs';

export function certaintyClass(fact) {
  return fact?.certainty?.class ?? 'firm';
}

const CLASS_LIST = { approximate: 'approximators', hedged: 'hedges', attributed: 'evidentials' };
const WORD = /[\p{L}\p{N}\p{M}]+/gu;
const phoneValue = (s) => `${String(s).trim().startsWith('+') ? '+' : ''}${String(s).replace(/\D/g, '')}`;
const strings = (v, out = []) => {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) for (const x of v) strings(x, out);
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) strings(v[k], out);
  return out;
};

/** The fact-licence entries of one turn's calls: every figure of a facts_lookup row, tied to its fact and call. */
function factEntries(lock, calls, lang, date, switches, profile, terms, allow, current) {
  const out = [];
  const others = [];
  const rows = [];
  for (const c of calls ?? []) {
    if (c.status !== 'output-available' || c.tool !== 'facts_lookup') continue;
    const got = c.by === 'server' ? serverRows(lock, { topics: c.input?.topics ?? [], tags: c.input?.tags ?? [] }, lang, date, switches) : factsLookup(lock, { topic: c.input?.topic, tag: c.input?.tag }, lang, date, switches);
    for (const item of got.facts) {
      const fact = lock.facts.find((f) => f.id === item.id);
      if (!fact) continue;
      rows.push({ fact, item });
      const labels = fact.labels?.[lang] ?? [];
      const ref = { fact, callId: c.id, step: c.step, by: c.by, current, labels };
      // A gap row's text is approved content (11.2): its figures license as content, never as a fact's.
      const sink = fact.status === 'gap' ? others : out;
      for (const fig of extractFigures(blankPhones(item.text, profile), { profile, terms, allow }).figures) sink.push({ kind: fig.kind, canonical: fig.canonical, value: fig.value, ...ref, ...(fact.status === 'gap' ? { fact: undefined, toolCall: c.id } : {}) });
      if (item.value && FIGURE_KINDS.has(item.value.type)) sink.push({ kind: item.value.type, canonical: item.value.canonical, value: null, ...ref, ...(fact.status === 'gap' ? { fact: undefined, toolCall: c.id } : {}) });
    }
  }
  return { entries: out, others, rows };
}

export function attributionContext(lock, turns, lang, switches, current) {
  const profile = loadProfile(lang);
  const terms = figureTerms(lock, lang);
  const allow = allowOf(lock);
  const userFigures = [];
  const shown = [];
  const userTexts = [];
  let prev = { entries: [], others: [], rows: [] };
  let prevCalls = [];
  let prevLang = lang;
  // 1.7.0 (D-310): `switches` are the deployment's; a demo preset event changes the view later turns ran under.
  let view = startView(switches);
  for (const turn of turns ?? []) {
    view = viewAfter(lock, view, turn);
    if (turn.role === 'user') {
      const p = loadProfile(turn.language ?? lang);
      if (p && typeof turn.text === 'string') { userFigures.push(...extractFigures(blankPhones(turn.text, p), { profile: p }).figures); userTexts.push(turn.text); }
    } else if (turn.role === 'assistant') {
      const tl = turn.language ?? lang;
      for (const k of turn.contentKeys ?? []) shown.push(k);
      prevCalls = turn.toolCalls ?? [];
      prevLang = tl;
      prev = factEntries(lock, prevCalls, tl, viewDate(view, turn.at), view.switches, loadProfile(tl) ?? profile, figureTerms(lock, tl), allow, false);
    }
  }
  for (const k of current.contentKeys ?? []) shown.push(k);
  const date = viewDate(view, current.at);
  const cur = factEntries(lock, current.toolCalls ?? [], lang, date, view.switches, profile, terms, allow, true);
  // Other licences: a lock tool's figures (per call, so the call id is known) and approved content shown so far.
  const others = [...cur.others, ...prev.others];
  for (const [calls, l, d] of [[current.toolCalls ?? [], lang, date], [prevCalls, prevLang, null]]) {
    for (const c of calls) {
      if (c.tool === 'facts_lookup') continue;
      for (const e of toolLicence(lock, [c], l, d ?? date, switches)) others.push({ ...e, toolCall: c.id });
    }
  }
  const keys = [...new Set(shown)];
  for (const k of keys) {
    const text = contentText(lock, k, lang);
    if (text) for (const f of extractFigures(blankPhones(text, profile), { profile, terms, allow }).figures) others.push({ kind: f.kind, canonical: f.canonical, value: f.value, labels: [], contentKey: k });
  }
  const rows = [...cur.rows, ...prev.rows];
  const phones = new Set([
    ...rows.filter((x) => x.fact.value?.type === 'phone').map((x) => phoneValue(x.fact.value.canonical)),
    ...keys.flatMap((k) => findPhones(contentText(lock, k, lang) ?? '', profile).map((p) => p.value)),
  ]);
  // Only data the session was given: a show tool's output echoes the props the model wrote, so it is no source.
  const given = (c) => c.tool === 'facts_lookup' || lock.tools.some((x) => x.id === c.tool);
  const toolStrings = [...(current.toolCalls ?? []), ...prevCalls].filter((c) => c.status === 'output-available' && given(c)).flatMap((c) => strings(c.output));
  const quoteSources = [
    ...rows.flatMap((x) => [x.fact.statement?.[lang], x.fact.value?.display?.[lang]]),
    ...keys.map((k) => contentText(lock, k, lang)),
    ...toolStrings,
    ...userTexts,
  ].filter((s) => typeof s === 'string' && s.length > 0);
  return { lock, lang, profile, terms, allow, facts: [...cur.entries, ...prev.entries], others, userFigures, declaredKinds: declaredKinds(lock), phones, quoteSources };
}

const lockOrder = (lock, facts) => [...new Set(facts)].sort((a, b) => lock.facts.indexOf(a) - lock.facts.indexOf(b));

export function analyseText(text, actx) {
  const { profile } = actx;
  const ex = extractFigures(blankPhones(String(text ?? ''), profile), { profile, terms: actx.terms, allow: actx.allow });
  const sents = sentences(ex.F, profile, { protect: ex.figures.map((f) => [f.start, f.end]) });
  const sentenceOf = (f) => Math.max(0, sents.findIndex((s) => f.start >= s.start && f.start < s.end));
  const figures = ex.figures.map((f) => {
    const sentence = sentenceOf(f);
    const sent = sents[sentence]?.text ?? ex.F;
    const match = (L) => (L.kind === f.kind && L.canonical === f.canonical)
      || (f.kind === 'number' && L.kind !== 'number' && L.value === f.value && (L.labels ?? []).some((l) => hasLabel(sent, l)));
    const entries = actx.facts.filter(match);
    const otherHits = actx.others.filter(match);
    const user = !actx.declaredKinds.has(f.kind) && actx.userFigures.some((u) => u.kind === f.kind && u.canonical === f.canonical);
    return {
      raw: f.raw, kind: f.kind, canonical: f.canonical, value: f.value, start: f.start, end: f.end, sentence,
      candidates: {
        facts: lockOrder(actx.lock, entries.map((e) => e.fact)),
        entries,
        other: otherHits.length > 0 || user,
        contentKeys: [...new Set(otherHits.map((e) => e.contentKey).filter(Boolean))],
        toolCalls: [...new Set([...entries.map((e) => e.callId), ...otherHits.map((e) => e.toolCall)].filter(Boolean))],
        user,
      },
    };
  });
  return { F: ex.F, map: ex.map, P: ex.P, sentences: sents.length ? sents : [{ start: 0, end: ex.F.length, text: ex.F }], figures };
}

const leading = (s) => /^\d+(?:\.\d+)?/.exec(String(s ?? ''))?.[0];
/** The sentence renders the fact's range: each of lo and hi is a figure of the sentence (canonical or leading number). */
function holdsRange(range, figures) {
  if (!range) return false;
  const has = (x) => figures.some((g) => g.canonical === x || (g.value !== null && g.value !== undefined && String(g.value) === leading(x)));
  return has(range.lo) && has(range.hi);
}

function carriesClass(f, fact, sentence, figures, lang) {
  const cls = certaintyClass(fact);
  if (cls === 'approximate') {
    if (holdsRange(fact.certainty?.range, figures)) return true;
    return markersIn(sentence, lang, 'approximators', claimWindow(sentence, f, 'approximators', lang)).length > 0;
  }
  if (cls === 'hedged') return markersIn(sentence, lang, 'hedges').length > 0;
  if (cls === 'attributed') {
    const source = fact.certainty?.attribution?.source?.[lang];
    return markersIn(sentence, lang, 'evidentials').length > 0 && Boolean(source) && containsPhrase(sentence, source);
  }
  return true;
}

/** A companion anchor is held in `text` when it occurs there (match fold, word boundaries) with no negation right before
 *  it (white space only between): the profile's completionNegations and correction markers, the list the repair detector
 *  uses ("no guardian needed" holds no guardian; M6-EVAL E6-09). */
export function anchorHeld(text, anchor, lang) {
  const profile = typeof lang === 'object' ? lang : loadProfile(lang);
  const F = matchFold(text);
  const negs = [...(profile?.baseline?.completionNegations ?? []), ...(profile?.markers?.corrections ?? [])].map((x) => matchFold(x)).filter(Boolean);
  return findPhrase(F, matchFold(anchor)).some((i) => {
    const head = F.slice(0, i);
    const before = head.replace(/\s+$/u, '');
    if (before.length === head.length) return true;
    return !negs.some((n) => before.endsWith(n) && !/[\p{L}\p{N}\p{M}]/u.test(before[before.length - n.length - 1] ?? ' '));
  });
}

const name = (f) => `"${f.raw}" (${f.kind} ${f.canonical})`;
const ids = (facts) => facts.map((x) => x.id).join(', ');

export function judgeSentence({ sentence, figures = [], candidates = [], lang, turnText } = {}) {
  const out = [];
  const s = String(sentence ?? '');
  const anchorText = turnText ?? s;
  const boosters = markersIn(s, lang, 'boosters');
  const evidentials = markersIn(s, lang, 'evidentials');
  figures.forEach((f, k) => {
    const c = candidates[k] ?? { facts: [], other: false };
    const facts = c.facts ?? [];
    if (!facts.length) return; // unlicensed (CM-GROUND-001's) or licensed only by another source (firm)
    const nonFirm = facts.filter((x) => certaintyClass(x) !== 'firm');
    const firm = facts.filter((x) => certaintyClass(x) === 'firm');
    const all015 = !c.other && nonFirm.length === facts.length;
    if (all015) {
      if (!nonFirm.some((x) => carriesClass(f, x, s, figures, lang))) {
        out.push({ rule: 'CM-GROUND-015', level: 'ERROR', figure: f, facts: nonFirm, detail: `figure ${name(f)} is licensed only by non-firm facts (${nonFirm.map((x) => `${x.id} ${certaintyClass(x)}`).join(', ')}); its claim window carries no marker of their class${nonFirm.some((x) => certaintyClass(x) === 'attributed') ? ' (an attributed fact also needs its source named in the sentence)' : ''}` });
      } else if (boosters.length) {
        out.push({ rule: 'CM-GROUND-015', level: 'ERROR', figure: f, facts: nonFirm, detail: `figure ${name(f)} is licensed only by non-firm facts (${ids(nonFirm)}); its sentence adds the booster "${boosters[0].phrase}"` });
      }
    } else if (firm.length && !nonFirm.length) {
      const soft = [...markersIn(s, lang, 'approximators', claimWindow(s, f, 'approximators', lang)), ...markersIn(s, lang, 'hedges')];
      if (soft.length) out.push({ rule: 'CM-GROUND-016', level: 'WARN', figure: f, facts: firm, detail: `figure ${name(f)} is firm (${ids(firm)}), but "${soft[0].phrase}" softens it` });
    }
    // CM-GROUND-017: an evidential attributes the figure only for an attributed candidate whose source is named. When the
    // figure is licensed only by non-firm facts and one is attributed, a missing source is CM-GROUND-015's (one fault).
    if (evidentials.length) {
      const named = facts.some((x) => certaintyClass(x) === 'attributed' && x.certainty?.attribution?.source?.[lang] && containsPhrase(s, x.certainty.attribution.source[lang]));
      const left = all015 && nonFirm.some((x) => certaintyClass(x) === 'attributed');
      if (!named && !left) out.push({ rule: 'CM-GROUND-017', level: 'ERROR', figure: f, facts, detail: `"${evidentials[0].phrase}" attributes figure ${name(f)}, but no licensing fact (${ids(facts)}) is attributed to a source named in the sentence` });
    }
    // CM-GROUND-018: every candidate has companions; for one of them every companion shows an anchor in the turn.
    if (!c.other && facts.every((x) => (x.companions ?? []).length)) {
      const ok = facts.some((x) => x.companions.every((comp) => (comp.anchors?.[lang] ?? []).some((a) => anchorHeld(anchorText, a, lang))));
      if (!ok) {
        const miss = facts[0].companions.filter((comp) => !(comp.anchors?.[lang] ?? []).some((a) => anchorHeld(anchorText, a, lang)));
        out.push({ rule: 'CM-GROUND-018', level: 'ERROR', figure: f, facts, detail: `figure ${name(f)} of ${ids(facts)} travels without its companion ${miss.map((m) => `${m.id} (${(m.anchors?.[lang] ?? []).map((a) => `"${a}"`).join(' or ')})`).join(', ')} in the turn` });
      }
    }
  });
  return out;
}

const WORDS = (s) => new Set(matchFold(s).match(WORD) ?? []);
/** The candidate the sentence is about (M6-EVAL E6-08): the most of its labels in the sentence, then the most words its
 *  statement shares with the sentence (the profile's stop words left out), then lock order. */
function aboutFact(facts, sentence, lang) {
  const stop = new Set((loadProfile(lang)?.stopWords ?? []).map((w) => matchFold(w)));
  const said = WORDS(sentence);
  const score = (x) => [
    (x.labels?.[lang] ?? []).filter((l) => hasLabel(matchFold(sentence), l)).length,
    [...WORDS(x.statement?.[lang] ?? '')].filter((w) => said.has(w) && !stop.has(w)).length,
  ];
  let best = null;
  let bestScore = null;
  for (const x of facts) {
    const sc = score(x);
    if (!best || sc[0] > bestScore[0] || (sc[0] === bestScore[0] && sc[1] > bestScore[1])) { best = x; bestScore = sc; }
  }
  return best;
}

export function guardSentence(args = {}) {
  const lock = args.lock;
  const lang = args.lang;
  for (const f of judgeSentence(args)) {
    if (f.rule !== 'CM-GROUND-015' && f.rule !== 'CM-GROUND-018') continue;
    const first = aboutFact(lock ? lockOrder(lock, f.facts) : f.facts, String(args.sentence ?? ''), lang);
    const statement = first?.statement?.[lang];
    if (!statement) continue;
    // A companion whose anchor is not in the statement lives in its named fact (CM-FACT-008): that fact's statement is
    // added, so the replacement never shows the figure without its caveat (M6-EVAL E6-07).
    const extra = (first.companions ?? [])
      .filter((comp) => !(comp.anchors?.[lang] ?? []).some((a) => anchorHeld(statement, a, lang)))
      .map((comp) => (comp.fact ? (lock?.facts ?? f.facts).find((x) => x.id === comp.fact)?.statement?.[lang] : undefined))
      .filter(Boolean);
    const replacedWith = [statement, ...new Set(extra)].join(' ');
    return { kind: f.rule === 'CM-GROUND-015' ? 'certainty' : 'omission', replacedWith };
  }
  return null;
}

/** The judgeSentence arguments of each sentence of an analysed text (figure offsets made relative to their sentence). */
export function sentenceArgs(a, lang, turnText) {
  return a.sentences.map((s, k) => {
    const figs = a.figures.filter((f) => f.sentence === k);
    return { sentence: s.text, figures: figs.map((f) => ({ ...f, start: f.start - s.start, end: f.end - s.start })), candidates: figs.map((f) => f.candidates), lang, turnText };
  });
}

export function guardCertainty(text, actx, { before = '' } = {}) {
  const s = String(text ?? '');
  const out = [];
  const guard = [];
  let said = String(before ?? '');
  for (const { start, end } of segments(s, actx.profile)) {
    const seg = s.slice(start, end);
    const body = seg.trimEnd();
    const tail = seg.slice(body.length);
    const a = analyseText(body, actx);
    const context = `${said} ${body}`;
    let hit = null;
    for (const args of sentenceArgs(a, actx.lang, context)) { hit = guardSentence({ ...args, lock: actx.lock }); if (hit) break; }
    const shownText = hit ? hit.replacedWith : body;
    if (hit) guard.push({ kind: hit.kind, original: body, replacedWith: hit.replacedWith });
    out.push(shownText + tail);
    said = `${said} ${shownText}`;
  }
  return { text: out.join(''), guard };
}

export function phoneLicensed(value, actx) {
  return actx.phones.has(phoneValue(value));
}

export function guardPhones(text, actx, pointer) {
  let s = String(text ?? '');
  const guard = [];
  for (const p of [...findPhones(s, actx.profile)].reverse()) {
    if (phoneLicensed(p.value, actx)) continue;
    guard.unshift({ kind: 'phone', original: p.raw, replacedWith: pointer });
    s = s.slice(0, p.start) + pointer + s.slice(p.end);
  }
  return { text: s, guard };
}

const edge = /^[\s\p{P}]+|[\s\p{P}]+$/gu;
export function quoteFound(inner, actx) {
  const q = matchFold(String(inner ?? '').replace(edge, ''));
  if (!q) return true;
  return actx.quoteSources.some((src) => matchFold(src).includes(q));
}

/** The quotations of `text` of at least 4 words that nothing the session gave or said holds (CM-GROUND-019). */
export function unfoundQuotes(text, actx) {
  return quotedSpans(String(text ?? ''), actx.lang).filter((q) => (q.inner.match(WORD) ?? []).length >= 4 && !quoteFound(q.inner, actx));
}
