// g0-terms.mjs — G0 part: the SKOS-shaped term vocabulary (SPEC 31.4). Built by PLAN step 45. Pure, like g0.mjs.
//
// checkTerms(lock, ctx) -> { findings: [{ rule, pointer, detail, level?, fix? }] }
//   Called by runG0 (scripts/lib/g0.mjs) once per lock, after the v1 rules, with the same ctx (unused here: every rule
//   reads the lock alone). runG0 keeps a finding only when its rule is one of RULE_IDS and `reported()` lets it through
//   (v1, or later with includeLater). Every rule here applies to every lock (none is "1.5.0+", 31.13); a lock without
//   concepts has nothing to judge. Every finding carries its own `fix.text` (CM-META-007); none has a patch, because each
//   fix needs the owner's words.
//
//   The match fold is matchFold with the language's style folds (recognise.foldsFor), the fold every phrase list uses.
//   CM-TERM-001  within one concept and one language, no two labels (any class) are equal on the match fold (SKOS S13).
//                One finding per clashing pair.
//   CM-TERM-002  a pref, alt or hidden label of one concept equals, on the match fold, a pref, alt or hidden label of
//                another concept in the same language, unless each names the other in `homograph_of` with a decision
//                that exists and is approved. One finding per pair of terms and language; the detail says when the two
//                labels differ only before folding ("resume" and "résumé"). 1.8.1: a forbidden label of one concept
//                that equals a pref, alt or hidden label of another is a finding too, with no homograph excuse.
//   CM-TERM-003  `broader` and `related` name existing terms and not the term itself; the broader graph has no cycle
//                (one finding per cycle, at its first member in lock order); no term is related to a term on its own
//                broader path, either way round (SKOS S27; `related` is symmetric in SKOS).
//   CM-TERM-004  every concept has a `definition` (its languages are CM-LOCK-006's).
//   CM-TERM-005  no forbidden or hidden label of a language occurs, on the match fold at word boundaries, in that
//                language's approved content (closing lines are approved content, `closings[].line_ref`), record text
//                (every LangText and LangList inside `records`) or register examples. A label that is also a banned
//                substitute's `wrong` entry is left to CM-PERSONA-002 (one fault, one rule; 31.4).
//   CM-TERM-006  every `terms` entry of a recogniser names a concept, and every label of its listed classes is among
//                the recogniser's phrases (match fold) in every language of the lock. `cm terms expand` proposes them.
import { matchFold } from './text.mjs';
import { foldsFor } from './recognise.mjs';
import { isConcept, labelsOf, labelHits, recognisersWithTerms, missingLabels } from './terms.mjs';

export const RULE_IDS = Object.freeze(['CM-TERM-001', 'CM-TERM-002', 'CM-TERM-003', 'CM-TERM-004', 'CM-TERM-005', 'CM-TERM-006']);

const MATCHED = ['pref', 'alt', 'hidden'];
const FIELD = { pref: 'pref_label', alt: 'alt_labels', hidden: 'hidden_labels', forbidden: 'forbidden_labels' };
const q = (s) => `"${s}"`;

export function checkTerms(lock, ctx) {
  const findings = [];
  const add = (rule, pointer, detail, fix) => findings.push({ rule, pointer, detail, fix: { text: fix } });
  const terms = lock.terms ?? [];
  const langs = lock.meta?.languages ?? [];
  const byId = new Map(terms.map((t) => [t.id, t]));
  const idx = new Map(terms.map((t, i) => [t.id, i]));
  const fold = (s, lang) => matchFold(s, foldsFor(lock, lang));

  // CM-TERM-001: labels of one concept pairwise distinct per language.
  terms.forEach((t, i) => {
    for (const lang of langs) {
      const seen = new Map();
      for (const l of labelsOf(t, lang)) {
        const f = fold(l.label, lang);
        const prior = seen.get(f);
        if (prior) {
          add('CM-TERM-001', `/terms/${i}/${FIELD[l.cls]}/${lang}`, `term ${t.id} (${lang}): its ${l.cls} label ${q(l.label)} equals its ${prior.cls} label ${q(prior.label)} after the match fold`,
            `Keep ${q(l.label)} in one class only for term ${t.id}: a label is preferred, alternative, hidden or forbidden, never two of them.`);
        } else seen.set(f, l);
      }
    }
  });

  // CM-TERM-002: no matched label shared by two concepts without a reviewed homograph record on both.
  const approved = new Set((lock.decisions ?? []).filter((d) => d.status === 'approved').map((d) => d.id));
  const names = (a, b) => (a.homograph_of ?? []).some((h) => h.term === b.id && approved.has(h.decision_id));
  for (const lang of langs) {
    const owner = new Map();
    const reported = new Set();
    terms.forEach((t, i) => {
      for (const l of labelsOf(t, lang, MATCHED)) {
        const f = fold(l.label, lang);
        const prior = owner.get(f);
        if (!prior) { owner.set(f, { t, i, label: l.label }); continue; }
        if (prior.t.id === t.id) continue; // CM-TERM-001's
        const key = `${prior.t.id}|${t.id}`;
        if (reported.has(key) || (names(t, prior.t) && names(prior.t, t))) continue;
        reported.add(key);
        const differ = l.label !== prior.label ? ` (they differ only before folding: ${q(prior.label)} and ${q(l.label)})` : '';
        add('CM-TERM-002', `/terms/${i}`, `terms ${prior.t.id} and ${t.id} (${lang}) share the label ${q(l.label)} after the match fold${differ}, with no homograph record on both naming an approved decision`,
          `Give ${q(l.label)} to one of ${prior.t.id} and ${t.id} only, or record the homograph: each term names the other in homograph_of with an approved owner decision.`);
      }
    });
    // A forbidden label of one concept that another concept uses (1.8.1, M6-EVAL E6-16): every correct mention of that
    // concept would be a CM-TERM-007 error. No homograph record excuses it.
    terms.forEach((t, i) => {
      for (const l of labelsOf(t, lang, ['forbidden'])) {
        const other = owner.get(fold(l.label, lang));
        if (!other || other.t.id === t.id) continue;
        add('CM-TERM-002', `/terms/${i}/forbidden_labels/${lang}`, `term ${t.id} (${lang}) forbids the label ${q(l.label)}, which term ${other.t.id} uses, so every correct mention of ${other.t.id} would be refused`,
          `Drop ${q(l.label)} from the forbidden labels of ${t.id}, or take it out of ${other.t.id}'s labels.`);
      }
    });
  }

  // CM-TERM-003: broader and related resolve, no self-reference, no broader cycle, nothing related on its broader path.
  terms.forEach((t, i) => {
    for (const rel of ['broader', 'related']) {
      (t[rel] ?? []).forEach((ref, k) => {
        if (ref === t.id) add('CM-TERM-003', `/terms/${i}/${rel}/${k}`, `term ${t.id} names itself in ${rel}`, `Remove ${t.id} from its own ${rel} list.`);
        else if (!byId.has(ref)) add('CM-TERM-003', `/terms/${i}/${rel}/${k}`, `term ${t.id}: ${rel} names ${q(ref)}, which is not a term`, `Point ${rel} of ${t.id} at an existing term id, or add the term ${ref}.`);
      });
    }
  });
  const parents = (t) => (t.broader ?? []).filter((r) => r !== t.id && byId.has(r));
  const cycles = new Set();
  const state = new Map(); // 1 on the stack, 2 done
  const stack = [];
  const visit = (id) => {
    state.set(id, 1);
    stack.push(id);
    for (const p of parents(byId.get(id))) {
      if (state.get(p) === 1) {
        const members = stack.slice(stack.indexOf(p));
        const key = [...members].sort().join('|');
        if (!cycles.has(key)) {
          cycles.add(key);
          const first = [...members].sort((a, b) => idx.get(a) - idx.get(b))[0];
          const at = members.indexOf(first);
          const path = [...members.slice(at), ...members.slice(0, at), first];
          add('CM-TERM-003', `/terms/${idx.get(first)}/broader`, `the broader graph has a cycle: ${path.join(' -> ')}`, `Break the cycle ${path.join(' -> ')}: a term is never broader than itself, directly or through others.`);
        }
      } else if (!state.has(p)) visit(p);
    }
    stack.pop();
    state.set(id, 2);
  };
  for (const t of terms) if (!state.has(t.id)) visit(t.id);
  const ancestors = (id) => {
    const out = new Set();
    const todo = [...parents(byId.get(id))];
    while (todo.length) {
      const a = todo.pop();
      if (out.has(a)) continue;
      out.add(a);
      todo.push(...parents(byId.get(a)));
    }
    return out;
  };
  terms.forEach((t, i) => {
    const up = ancestors(t.id);
    (t.related ?? []).forEach((ref, k) => {
      if (ref === t.id || !byId.has(ref)) return;
      if (up.has(ref)) add('CM-TERM-003', `/terms/${i}/related/${k}`, `term ${t.id} is related to ${ref}, which is on its own broader path`, `Remove ${ref} from related of ${t.id}: a broader term is already linked by broader.`);
      else if (ancestors(ref).has(t.id)) add('CM-TERM-003', `/terms/${i}/related/${k}`, `term ${t.id} is related to ${ref}, which has ${t.id} on its broader path`, `Remove ${ref} from related of ${t.id}: a narrower term is already linked by broader.`);
    });
  });

  // CM-TERM-004: every concept has a definition.
  terms.forEach((t, i) => {
    if (isConcept(t) && !t.definition) add('CM-TERM-004', `/terms/${i}`, `concept ${t.id} has no definition`, `Write a definition for ${t.id} in every language of the bot, from its sources or the owner's words.`);
  });

  // CM-TERM-005: no forbidden or hidden label in approved content, record text or register examples of its language.
  for (const lang of langs) {
    const folds = foldsFor(lock, lang);
    const subs = new Set((lock.banned?.substitutes ?? []).flatMap((b) => b.wrong?.[lang] ?? []).map((w) => matchFold(w, folds)));
    const texts = [];
    (lock.approved_content ?? []).forEach((c, i) => { if (typeof c.text?.[lang] === 'string') texts.push([`/approved_content/${i}/text/${lang}`, c.text[lang], `approved content ${c.key}`]); });
    (lock.registers ?? []).forEach((r, i) => { if (typeof r.example?.[lang] === 'string') texts.push([`/registers/${i}/example/${lang}`, r.example[lang], `register ${r.id}'s example`]); });
    (lock.records ?? []).forEach((r, i) => { for (const [p, s] of langStrings(r, lang, langs, `/records/${i}`)) texts.push([p, s, `record ${r.id}`]); });
    for (const [pointer, s, what] of texts) {
      const hit = labelHits(s, lock, lang, ['forbidden', 'hidden']).find((h) => !(h.cls === 'forbidden' && subs.has(matchFold(h.label, folds))));
      if (hit) add('CM-TERM-005', pointer, `${what} (${lang}) says the ${hit.cls} label ${q(hit.label)} of term ${hit.term}`,
        `Rewrite ${what} with the preferred label of ${hit.term}${byId.get(hit.term)?.pref_label?.[lang] ? ` (${q(byId.get(hit.term).pref_label[lang])})` : ''} or an alternative one; a ${hit.cls} label is never shown.`);
    }
  }

  // CM-TERM-006: a recogniser's terms are expanded into its phrases.
  for (const [ptr, rec] of recognisersWithTerms(lock)) {
    rec.terms.forEach((entry, k) => {
      if (!isConcept(byId.get(entry.term))) {
        add('CM-TERM-006', `${ptr}/terms/${k}`, `the recogniser lists term ${q(entry.term)}, which is not a concept (no such term, or one without pref_label)`, `Point the entry at a concept term, or remove it.`);
        return;
      }
      for (const lang of langs) {
        const missing = missingLabels(lock, rec, entry, lang);
        if (missing.length) add('CM-TERM-006', `${ptr}/phrases/${lang}`, `the recogniser lists term ${entry.term} (${entry.classes.join(', ')}) but its ${lang} phrases lack ${missing.map(q).join(', ')}`,
          `Run cm terms expand --bot <dir>, copy the proposed phrases into the draft and freeze; or drop the classes you do not want matched.`);
      }
    });
  }
  return { findings };
}

/** Every LangText string and LangList item of `lang` inside `v`: an object whose keys are all languages of the lock. */
function langStrings(v, lang, langs, ptr, out = []) {
  if (Array.isArray(v)) { v.forEach((x, i) => langStrings(x, lang, langs, `${ptr}/${i}`, out)); return out; }
  if (!v || typeof v !== 'object') return out;
  const keys = Object.keys(v);
  if (keys.length && keys.every((k) => langs.includes(k))) {
    const x = v[lang];
    if (typeof x === 'string') out.push([`${ptr}/${lang}`, x]);
    else if (Array.isArray(x)) x.forEach((s, i) => { if (typeof s === 'string') out.push([`${ptr}/${lang}/${i}`, s]); });
    return out;
  }
  for (const k of keys) langStrings(v[k], lang, langs, `${ptr}/${k}`, out);
  return out;
}
