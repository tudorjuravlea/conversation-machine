// slots.mjs — deterministic slot parsing, shared by the runtime and G2 (SPEC 6.4.14, 16.3). No model.
//
// parseSlot(lock, slotId, text, { language, lastResults }) -> { ok: true, value } | { ok: false, reason }
//   reason is "no_input" (empty submission) or "no_match".
//   enum        one value whose id, label or synonym appears in the match-folded text (two values = no match)
//   email       the whole text is one address of the profile's strict e-mail shape
//   name, text  no question mark, length within `validation`
//   option_ref  the text equals an item's id, or equals its label after the match fold; items are read
//               from the bound tool's last result at the bound pointer
//   integer     digits only, within `validation` minimum and maximum
//   boolean     a yes or no word of the language
//   date        exactly one date figure
// listenValue(lock, slot, text, language) -> value id | null: a `listen` enum slot filled from any user turn (1.3.0)
import { loadProfile, matchFold, findPhrase, sentences } from './text.mjs';
import { getPointer } from './json.mjs';
import { foldsFor } from './recognise.mjs';
import { extractFigures } from './figures.mjs';

const YES = { en: ['yes', 'yeah', 'yep', 'sure'], es: ['si', 'claro', 'vale'] };
const NO = { en: ['no', 'nope'], es: ['no'] };

export function boundItems(lock, slot, lastResults = {}) {
  if (!slot.bound_to) return [];
  const items = getPointer(lastResults[slot.bound_to.tool], slot.bound_to.pointer);
  return Array.isArray(items) ? items : [];
}

export function parseSlot(lock, slotId, text, { language, lastResults = {} } = {}) {
  const slot = lock.slots.find((s) => s.id === slotId);
  if (!slot) return { ok: false, reason: 'no_match' };
  const t = String(text ?? '').trim();
  if (!t) return { ok: false, reason: 'no_input' };
  const profile = loadProfile(language);
  const folds = foldsFor(lock, language);
  const f = matchFold(t, folds);
  const no = { ok: false, reason: 'no_match' };
  switch (slot.type) {
    case 'enum': {
      const hits = (slot.values ?? []).filter((v) => [v.id, v.label?.[language], ...(v.synonyms?.[language] ?? [])]
        .filter(Boolean).some((w) => findPhrase(f, matchFold(w, folds)).length));
      return hits.length === 1 ? { ok: true, value: hits[0].id } : no;
    }
    case 'email':
      return new RegExp(`^${profile.shapes.email}$`).test(t) ? { ok: true, value: t } : no;
    case 'name':
    case 'text': {
      const v = slot.validation ?? {};
      // A free-text privacy field (the anonymous feedback, 16.9) takes a question as its value (M5-EVAL E5-09).
      const field = slot.privacy_ref ? (lock.privacy?.fields ?? []).find((x) => x.id === slot.privacy_ref) : null;
      const questions = slot.type === 'text' && field?.kind === 'free_text';
      if ((t.includes('?') && !questions) || t.length < (v.minLength ?? 1) || t.length > v.maxLength) return no;
      return { ok: true, value: t };
    }
    case 'option_ref': {
      const idf = slot.bound_to.id_field;
      for (const item of boundItems(lock, slot, lastResults)) {
        if (item?.[idf] === t) return { ok: true, value: item[idf] };
        if (typeof item?.label === 'string' && matchFold(item.label, folds) === f) return { ok: true, value: item[idf] };
      }
      return no;
    }
    case 'integer': {
      if (!/^-?\d+$/.test(t)) return no;
      const n = Number(t);
      const v = slot.validation ?? {};
      if ((v.minimum !== undefined && n < v.minimum) || (v.maximum !== undefined && n > v.maximum)) return no;
      return { ok: true, value: n };
    }
    case 'boolean':
      if ((YES[language] ?? []).includes(f)) return { ok: true, value: true };
      if ((NO[language] ?? []).includes(f)) return { ok: true, value: false };
      return no;
    case 'date': {
      const dates = extractFigures(t, { profile }).figures.filter((x) => x.kind === 'date');
      return dates.length === 1 ? { ok: true, value: dates[0].canonical } : no;
    }
    default:
      return no;
  }
}

/**
 * The value a `listen` slot takes from one user turn (SPEC 6.4.14, 1.3.0), or null to leave it unchanged: exactly one
 * value whose match-folded label or synonym occurs at word boundaries in a sentence that holds none of the profile's
 * negations (the baseline negation list, as recognisers honour negations per sentence; D-041).
 */
export function listenValue(lock, slot, text, language) {
  const profile = loadProfile(language);
  if (!profile || !slot?.listen || slot.type !== 'enum') return null;
  const folds = foldsFor(lock, language);
  const negs = (profile.baseline?.completionNegations ?? []).map((n) => matchFold(n, folds)).filter(Boolean);
  const hits = new Set();
  for (const s of sentences(String(text ?? ''), profile)) {
    const f = matchFold(s.text, folds);
    if (negs.some((n) => findPhrase(f, n).length)) continue;
    for (const v of slot.values ?? []) {
      if ([v.label?.[language], ...(v.synonyms?.[language] ?? [])].filter(Boolean).some((w) => findPhrase(f, matchFold(w, folds)).length)) hits.add(v.id);
    }
  }
  return hits.size === 1 ? [...hits][0] : null;
}
