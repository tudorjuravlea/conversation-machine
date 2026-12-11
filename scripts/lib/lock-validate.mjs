// lock-validate.mjs — shape checks every lock must pass before any other rule can read it.
//
// validateLock(lock) -> [{ rule, pointer, message }], in a fixed order:
//   CM-LOCK-001  JSON Schema 2020-12 (conversation-lock.schema.json, ajv strict mode, pinned version),
//                plus the one shape a schema cannot state: a `terms` entry may not be a pure number,
//                money, percent, time or date shape (SPEC 6.4.24).
//   CM-LOCK-011  every tool input and output schema, component prop schema and action payload schema is
//                inside SchemaLite (scripts/lib/schema-lite.mjs).
//   CM-LOCK-006  every LangText and LangList, `style.per_language` and `persona.address_form` covers
//                exactly the languages of `meta.languages` (1.5.0, PLAN step 42: the new LangText and LangList fields of
//                SPEC 31.0 too; recogniser `terms` name classes, not texts).
// Used by `cm freeze` (before writing) and by G0 (scripts/lib/g0.mjs).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { validateSchemaLite } from './schema-lite.mjs';
import { loadProfile } from './text.mjs';
import { extractFigures } from './figures.mjs';

const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const addFormats = require('ajv-formats');

const SCHEMA = JSON.parse(readFileSync(new URL('../../conversation-lock.schema.json', import.meta.url), 'utf8'));
let validator = null;
function compiled() {
  if (!validator) {
    const ajv = new Ajv2020({ strict: true, allErrors: true, strictTypes: false, strictRequired: false });
    addFormats(ajv, ['date', 'date-time', 'email', 'uri']);
    validator = ajv.compile(SCHEMA);
  }
  return validator;
}

const RECOGNISERS = ['intents/*/recogniser', 'escalation/triggers/*/recogniser', 'scope/forbidden_topics/*/recogniser', 'commitments/*/claim', 'demo_presets/*/recogniser'];
export const LANGTEXT_PATHS = ['facts/*/statement', 'facts/*/value/display', 'audiences/*/label', 'persona/name',
  'approved_content/*/text', 'banned/substitutes/*/use_term', 'slots/*/values/*/label', 'escalation/channels/*/hours',
  'tools/*/description', 'tools/*/waiting_label', 'components/*/description', 'links/*/label',
  // 1.4.0 records (6.4.27); a person's `name` is a plain string and is skipped by coverage().
  'records/*/name', 'records/*/role', 'records/*/bio', 'records/*/title', 'records/*/description', 'records/*/items/*/text',
  'records/*/columns/*/title', 'records/*/cards/*/title', 'records/*/cards/*/owner_role',
  // 1.5.0 (SPEC 31.0; PLAN step 42): certainty, the SKOS term fields, the refusal shape, register examples and texts, traits.
  'facts/*/certainty/cue', 'facts/*/certainty/attribution/source', 'terms/*/pref_label', 'terms/*/definition', 'terms/*/scope_note',
  'approved_content/*/shape/reason', 'approved_content/*/shape/alternative', 'approved_content/*/shape/person/text',
  'registers/*/example', 'registers/*/when_text', 'persona/traits/*/behaviour_text'];
export const LANGLIST_PATHS = ['facts/*/labels', 'banned/phrases/*/text', 'banned/substitutes/*/wrong', 'banned/self_claims',
  'slots/*/values/*/synonyms', 'tools/*/figures/*/labels', 'terms/*/text', 'records/*/tags', 'components/*/guidance/use_when', 'components/*/guidance/avoid_when',
  // 1.5.0 (SPEC 31.0): companion anchors, the term label lists and the out-of-scope corpus.
  'facts/*/companions/*/anchors', 'terms/*/alt_labels', 'terms/*/hidden_labels', 'terms/*/forbidden_labels', 'intent_taxonomy/oos_corpus',
  ...RECOGNISERS.flatMap((r) => [`${r}/phrases`, `${r}/negations`, `${r}/corpus/must_match`, `${r}/corpus/must_not_match`])];
const KEYSET_PATHS = ['style/per_language', 'persona/address_form'];

/** Every [pointer, value] the pattern ("a/*\/b") addresses in obj, in file order. */
export function at(obj, pattern) {
  let cur = [['', obj]];
  for (const seg of pattern.split('/')) {
    const next = [];
    for (const [p, v] of cur) {
      if (v === undefined || v === null) continue;
      if (seg === '*') { if (Array.isArray(v)) v.forEach((x, i) => next.push([`${p}/${i}`, x])); }
      else if (typeof v === 'object' && seg in v) next.push([`${p}/${seg}`, v[seg]]);
    }
    cur = next;
  }
  return cur;
}

function coverage(lock) {
  const errs = [];
  const langs = lock.meta.languages;
  const check = (pointer, value) => {
    if (typeof value === 'string') return;
    const keys = Object.keys(value ?? {});
    for (const l of langs) if (!keys.includes(l)) errs.push({ rule: 'CM-LOCK-006', pointer, message: `missing language "${l}"` });
    for (const k of keys) if (!langs.includes(k)) errs.push({ rule: 'CM-LOCK-006', pointer: `${pointer}/${k}`, message: `language "${k}" is not in meta.languages` });
  };
  for (const p of [...LANGTEXT_PATHS, ...LANGLIST_PATHS, ...KEYSET_PATHS]) for (const [ptr, v] of at(lock, p)) check(ptr, v);
  if (!langs.includes(lock.meta.defaultLanguage)) errs.push({ rule: 'CM-LOCK-006', pointer: '/meta/defaultLanguage', message: 'defaultLanguage is not in meta.languages' });
  return errs;
}

function schemaLiteErrors(lock) {
  const errs = [];
  const targets = [...at(lock, 'tools/*/input_schema'), ...at(lock, 'tools/*/output_schema'), ...at(lock, 'components/*/actions/*/payload_schema')];
  // A prop bound to facts_lookup /facts may leave out its schema: it is generated (SPEC 6.4.19; CM-LOCK-031).
  for (const [ptr, c] of at(lock, 'components/*')) for (const name of Object.keys(c.props ?? {}).sort()) if (c.props[name].schema !== undefined) targets.push([`${ptr}/props/${name}/schema`, c.props[name].schema]);
  for (const [ptr, s] of targets) for (const e of validateSchemaLite(s, ptr)) errs.push({ rule: 'CM-LOCK-011', pointer: e.pointer, message: e.message });
  return errs;
}

function termShapes(lock) {
  const errs = [];
  for (const [ptr, term] of at(lock, 'terms/*')) {
    for (const lang of Object.keys(term.text ?? {})) {
      const profile = loadProfile(lang);
      if (!profile) continue;
      term.text[lang].forEach((t, i) => {
        const ex = extractFigures(t, { profile });
        let rest = ex.F;
        for (const f of [...ex.figures].reverse()) rest = rest.slice(0, f.start) + rest.slice(f.end);
        if (ex.figures.length && !/\p{L}/u.test(rest)) {
          errs.push({ rule: 'CM-LOCK-001', pointer: `${ptr}/text/${lang}/${i}`, message: `term "${t}" is a pure figure shape` });
        }
      });
    }
  }
  return errs;
}

export function validateLock(lock) {
  const v = compiled();
  if (!v(lock)) {
    return v.errors.map((e) => ({ rule: 'CM-LOCK-001', pointer: e.instancePath, message: `${e.message}${e.params && e.params.additionalProperty ? ` (${e.params.additionalProperty})` : ''}` }));
  }
  const shape = termShapes(lock);
  if (shape.length) return shape;
  const lite = schemaLiteErrors(lock);
  if (lite.length) return lite;
  return coverage(lock);
}
