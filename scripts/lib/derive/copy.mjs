// copy.mjs — `copy.<lang>.json` (SPEC 11.1): every approved content key, link label, tool description and
// waiting label in one language, so the runtime and the prompt read one source of text.
//
// copyFor(lock, lang) -> { content: { key: text }, links: { id: label }, tools: { id: description }, waiting: { id: label },
//   engine: the prompt's guidance lines in this language (prompt.mjs engineCopy; from schema 1.5.0 the answer lines end
//   with the figure-display line and, in free voice, `traits` and `tone` hold the persona and tone-by-moment lines,
//   each a heading line then one line per item, SPEC 31.11 K1) }
//   `tools` covers the whole tool table: lock tools, facts_lookup (engine text) and show_<componentId> (the
//   component's description).
//   guidance (D-324, only for a lock whose components carry guidance): { <componentId>: { use_when: [...], avoid_when: [...] } }.
import { toolTable } from '../policy.mjs';
import { engineCopy } from './prompt.mjs';
import { loadProfile } from '../text.mjs';

export const FACTS_LOOKUP_DESCRIPTION = {
  en: 'Looks up the facts the desk has approved on one topic, in the session language.',
  es: 'Busca los datos aprobados sobre un tema, en el idioma de la sesión.',
};

export function toolDescription(lock, id, lang) {
  // A language the engine does not ship names facts_lookup through its external profile's prompt block (SPEC 13.6).
  if (id === 'facts_lookup') return FACTS_LOOKUP_DESCRIPTION[lang] ?? loadProfile(lang)?.prompt?.factsLookup ?? FACTS_LOOKUP_DESCRIPTION.en;
  if (id.startsWith('show_')) return lock.components.find((c) => `show_${c.id}` === id)?.description?.[lang] ?? '';
  return lock.tools.find((t) => t.id === id)?.description?.[lang] ?? '';
}

export function copyFor(lock, lang) {
  return {
    content: Object.fromEntries(lock.approved_content.map((c) => [c.key, c.text[lang]])),
    links: Object.fromEntries(lock.links.map((l) => [l.id, l.label[lang]])),
    tools: Object.fromEntries(toolTable(lock).map((t) => [t.id, toolDescription(lock, t.id, lang)])),
    waiting: Object.fromEntries(lock.tools.filter((t) => t.waiting_label).map((t) => [t.id, t.waiting_label[lang]])),
    engine: engineCopy(lock, lang),
    // D-324: component guidance, only when the lock has some; the prompt prints it, the tool description does not.
    ...(lock.components.some((c) => c.guidance)
      ? { guidance: Object.fromEntries(lock.components.filter((c) => c.guidance).map((c) => [c.id, { use_when: c.guidance.use_when[lang] ?? [], avoid_when: c.guidance.avoid_when[lang] ?? [] }])) }
      : {}),
  };
}
