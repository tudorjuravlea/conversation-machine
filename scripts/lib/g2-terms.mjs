// g2-terms.mjs — G2 and G3 part: no forbidden or hidden label in what the assistant writes (SPEC 31.4 CM-TERM-007).
// Built by PLAN step 45. Pure.
//
// judgeTermsText(tc) -> { findings: [{ rule, pointer?, detail, level? }] }: CM-TERM-007 on the assistant text of one turn,
//   called by judgeTranscript (scripts/lib/g2.mjs) with the turn context described in g2-attrib.mjs. Every assistant turn
//   is judged, whatever its route: approved text carrying such a label is a G0 fault (CM-TERM-005) as well.
// judgeTermsProp(pc) -> { findings }: CM-TERM-007 on one model-written prop, called by judgeG3 (scripts/lib/g3.mjs) in
//   CM-UI-003's code path, with pc = { lock, t, r, i, turn, lang, profile, folds, component, name, text, pointer }.
// One finding per text or prop, naming the first label found (match fold, word boundaries, terms.labelHits).
// A word that is both a forbidden label and a substitute's `wrong` entry is CM-PERSONA-002's (one fault, one rule).
import { matchFold } from './text.mjs';
import { foldsFor } from './recognise.mjs';
import { labelHits } from './terms.mjs';

export const RULE_IDS = Object.freeze(['CM-TERM-007']);

function firstHit(lock, text, lang) {
  const folds = foldsFor(lock, lang);
  const subs = new Set((lock.banned?.substitutes ?? []).flatMap((b) => b.wrong?.[lang] ?? []).map((w) => matchFold(w, folds)));
  return labelHits(text, lock, lang, ['forbidden', 'hidden']).find((h) => !(h.cls === 'forbidden' && subs.has(matchFold(h.label, folds))));
}

export function judgeTermsText(tc) {
  const hit = firstHit(tc.lock, tc.turn?.text ?? '', tc.lang);
  return { findings: hit ? [{ rule: 'CM-TERM-007', pointer: `/turns/${tc.i}/text`, detail: `the assistant says the ${hit.cls} label "${hit.label}" of term ${hit.term}` }] : [] };
}

export function judgeTermsProp(pc) {
  const hit = firstHit(pc.lock, pc.text ?? '', pc.lang);
  return { findings: hit ? [{ rule: 'CM-TERM-007', pointer: pc.pointer, detail: `model prop ${pc.name} says the ${hit.cls} label "${hit.label}" of term ${hit.term}` }] : [] };
}
