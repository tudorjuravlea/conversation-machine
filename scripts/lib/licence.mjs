// licence.mjs — the figure licence of an assistant turn (SPEC 13.4, 16.5). Shared by G2 and the runtime's wire guard,
// so the guard licenses exactly what G2 will accept (one implementation, SPEC 16.5).
//
//   FIGURE_KINDS                         the figure kinds a fact value or a tool figure may declare
//   valuesAt(obj, pointer)               values at a JSON pointer whose segments may be "*" (every array index)
//   declaredKinds(lock)                  the figure kinds the bot has data for (a user figure never licenses them)
//   labelIndex(lock, lang)               every money, percent and duration fact value with its labels (CM-GROUND-013)
//   toolLicence(lock, calls, lang, date, switches)
//                                        the figures the successful tool calls of one turn license: facts_lookup is
//                                        recomputed from the lock (never read from its recorded output); a lock tool
//                                        licenses the figures of the kind each `figures` entry declares, at its pointer
//   contentFigures(lock, keys, lang)     the figures in the approved texts of content keys (no labels)
//   licenceContext(lock, turns, lang, switches, current)
//                                        the text-judgement context (textrules.mjs) for the assistant turn `current`
//                                        after the earlier `turns` of a transcript, built the way G2 builds it: this
//                                        turn's tool licence, the previous assistant turn's, the figures of every
//                                        approved text so far (this turn's included), the user figures, the redacted
//                                        digests and the masked-e-mail allowance. `switches` are the session's
//                                        deployment switches (transcript session.switches); 1.7.0 (D-310): a demo
//                                        preset event among `turns` changes the date and switches every later turn's
//                                        facts are recomputed under (presets.mjs startView, viewAfter).
import { extractFigures } from './figures.mjs';
import { getPointer } from './json.mjs';
import { blankPhones } from './links.mjs';
import { loadProfile, countQuestions } from './text.mjs';
import { factsLookup, serverRows } from './facts.mjs';
import { figureTerms } from './terms.mjs';
import { startView, viewAfter, viewDate } from './presets.mjs';

export const FIGURE_KINDS = new Set(['money', 'number', 'percent', 'date', 'time', 'duration']);

export function valuesAt(obj, pointer) {
  let cur = [obj];
  for (const seg of pointer.split('/').slice(1)) {
    const next = [];
    for (const v of cur) {
      if (seg === '*') { if (Array.isArray(v)) next.push(...v); } else {
        const x = getPointer(v, `/${seg}`);
        if (x !== undefined) next.push(x);
      }
    }
    cur = next;
  }
  return cur;
}

export function declaredKinds(lock) {
  return new Set([
    ...lock.facts.map((f) => f.value?.type).filter((k) => FIGURE_KINDS.has(k)),
    ...lock.tools.flatMap((x) => (x.figures ?? []).map((g) => g.kind)),
  ]);
}

export const allowOf = (lock) => ({ links: lock.links.map((l) => l.url), addresses: lock.escalation.channels.map((c) => c.address) });

export function labelIndex(lock, lang) {
  return lock.facts.filter((f) => f.value && ['money', 'percent', 'duration'].includes(f.value.type))
    .map((f) => ({ kind: f.value.type, canonical: f.value.canonical, labels: f.labels?.[lang] ?? [] }));
}

export function toolLicence(lock, calls, lang, date, switches) {
  const profile = loadProfile(lang);
  const terms = figureTerms(lock, lang);
  const allow = allowOf(lock);
  const lic = [];
  for (const c of calls) {
    if (c.status !== 'output-available') continue;
    if (c.tool === 'facts_lookup') {
      // A server prefetch (11.2) licenses the rows its recorded selection gives; a model call, its topic's rows.
      const recomputed = c.by === 'server' ? serverRows(lock, { topics: c.input?.topics ?? [], tags: c.input?.tags ?? [] }, lang, date, switches) : factsLookup(lock, { topic: c.input?.topic, tag: c.input?.tag }, lang, date, switches);
      for (const item of recomputed.facts) {
        const fact = lock.facts.find((f) => f.id === item.id);
        const labels = fact?.labels?.[lang] ?? [];
        // A phone's digit groups are no figures (SPEC 31.1 A7; D-225): blanked before extraction, here and below.
        for (const fig of extractFigures(blankPhones(item.text, profile), { profile, terms, allow }).figures) lic.push({ kind: fig.kind, canonical: fig.canonical, value: fig.value, labels });
        if (item.value && FIGURE_KINDS.has(item.value.type)) lic.push({ kind: item.value.type, canonical: item.value.canonical, value: null, labels });
      }
    } else {
      const lt = lock.tools.find((x) => x.id === c.tool);
      for (const g of lt?.figures ?? []) {
        for (const v of valuesAt(c.output, g.pointer)) {
          if (typeof v !== 'string' && typeof v !== 'number') continue;
          for (const fig of extractFigures(blankPhones(String(v), profile), { profile, terms }).figures) if (fig.kind === g.kind) lic.push({ kind: fig.kind, canonical: fig.canonical, value: fig.value, labels: g.labels?.[lang] ?? [] });
        }
      }
    }
  }
  return lic;
}

export function contentFigures(lock, keys, lang) {
  const profile = loadProfile(lang);
  if (!profile) return [];
  const terms = figureTerms(lock, lang);
  const allow = allowOf(lock);
  const out = [];
  for (const k of keys) {
    const c = lock.approved_content.find((x) => x.key === k);
    if (c?.text?.[lang]) out.push(...extractFigures(blankPhones(c.text[lang], profile), { profile, terms, allow }).figures.map((f) => ({ kind: f.kind, canonical: f.canonical, value: f.value, labels: [] })));
  }
  return out;
}

/**
 * The textrules.mjs context for a turn being written. `turns` are the transcript turns before it; `current` is
 * { toolCalls, contentKeys, at, modelProps? } of the turn so far. The language of each earlier turn is the one it
 * carries; G2 uses the replayed language, which equals it in a transcript G2 accepts (CM-PERSONA-003, 007).
 */
export function licenceContext(lock, turns, lang, switches, current) {
  const profile = loadProfile(lang);
  const privacy = new Map(lock.privacy.fields.map((p) => [p.id, p]));
  const redacted = [];
  const userFigures = [];
  const approved = [];
  let prevToolLicence = [];
  let view = startView(switches);
  for (const turn of turns) {
    view = viewAfter(lock, view, turn);
    if (turn.role === 'user') {
      for (const red of turn.redacted ?? []) redacted.push({ field: red.field, shape: red.shape, digest: red.digest });
      const p = loadProfile(turn.language ?? lang);
      if (p) userFigures.push(...extractFigures(blankPhones(turn.text, p), { profile: p }).figures);
    } else if (turn.role === 'assistant') {
      const tl = turn.language ?? lang;
      approved.push(...contentFigures(lock, turn.contentKeys ?? [], tl));
      prevToolLicence = toolLicence(lock, turn.toolCalls ?? [], tl, viewDate(view, turn.at), view.switches);
    }
  }
  approved.push(...contentFigures(lock, current.contentKeys ?? [], lang));
  const thisLicence = toolLicence(lock, current.toolCalls ?? [], lang, viewDate(view, current.at), view.switches);
  const allow = allowOf(lock);
  const props = current.modelProps ?? [];
  return {
    lang, profile, style: lock.style.per_language[lang], terms: figureTerms(lock, lang), links: allow.links, addresses: allow.addresses,
    licensed: [...thisLicence, ...prevToolLicence, ...approved], labelIndex: [...labelIndex(lock, lang), ...thisLicence, ...prevToolLicence],
    userFigures, declaredKinds: declaredKinds(lock), skipDigests: new Set(redacted.map((x) => x.digest)),
    extraQuestions: profile ? props.reduce((n, s) => n + countQuestions(s, profile), 0) : 0,
    maskedOk: redacted.some((x) => privacy.get(x.field)?.kind === 'email' && privacy.get(x.field)?.echo === 'masked'),
    otherProfiles: lock.meta.languages.filter((l) => l !== lang).map((l) => loadProfile(l)).filter(Boolean),
  };
}
