// component-schema.mjs — the schema of a component prop, authored or generated (SPEC 6.4.19, 11.2, F-011).
//
// FACT_ROWS_SCHEMA            the generated `fact_card` row schema: the `facts` array of facts_lookup's output,
//                             each row `{ id, text, value? }` with `value: { type, canonical, display }`.
// isFactRowsBind(def)         true for a prop bound to facts_lookup at /facts (with or without a `bind.facts` subset).
// propSchema(def, comp, name) the authored `schema`, or FACT_ROWS_SCHEMA for a facts_lookup /facts prop with none, or
//                             (1.4.0) the kind contract's schema for a contract prop of a record-fed kind, or a plain
//                             string of at most 500 characters for a lock prop with neither.
// propsSchema(comp)           the object schema of all a component's props (no extra keys, none required).
// KIND_CONTRACTS (1.4.0, SPEC 14.1) per record-fed kind: { record, multi?, props: { name: { sources, required?, schema,
//                             figure? } }, actions: allowed action kinds, maxBytes, depth } (depth: the props' own nesting,
//                             which CM-UI-015 allows above the instance's max_depth).
//                             Schema 1.6.0 (PLAN step 61, D-307): `pick: 'many'` (cover_carousel) takes an optional
//                             `selected` array of the instance's record ids (a subset, in order; all when left out);
//                             `maxRecords` caps the records an instance lists; `itemAsk` names the list prop whose items
//                             an `ask` action asks about (ITEM_PLACEHOLDER in its label is the item's title).
// Used by derive (zod emission and show schemas), G0 (CM-LOCK-012, 031) and G3 (CM-UI-011), so the three agree.
import { FACTS_LOOKUP_OUTPUT_SCHEMA } from './facts.mjs';

export const FACT_ROWS_SCHEMA = FACTS_LOOKUP_OUTPUT_SCHEMA.properties.facts;

export function isFactRowsBind(def) {
  return def?.source === 'bound' && def.bind?.tool === 'facts_lookup' && def.bind.pointer === '/facts';
}

const S = (n) => ({ type: 'string', maxLength: n });
const obj = (properties, required) => ({ type: 'object', additionalProperties: false, required, properties });
const arr = (items, max) => ({ type: 'array', maxItems: max, items });
const IMAGE = obj({ url: S(500), alt: S(200) }, ['url', 'alt']);
const FIG = obj({ display: S(80), canonical: S(40) }, ['display', 'canonical']);
const LINK = obj({ id: S(64), label: S(80) }, ['id', 'label']);
const LEAD = { sources: ['model'], schema: S(300) };
const COVER = { image: IMAGE, title: S(80), description: S(300), tags: arr(S(24), 6) };
/** The placeholder of an item ask's label (D-307): the label text holds it exactly once; the item's title replaces it. */
export const ITEM_PLACEHOLDER = '{item}';
export const KIND_CONTRACTS = Object.freeze({
  profile_card: { record: 'person', props: { name: { sources: ['lock'], required: true, schema: S(80) }, role: { sources: ['lock'], required: true, schema: S(80) },
    photo: { sources: ['lock'], schema: IMAGE }, bio: { sources: ['lock'], required: true, schema: S(300) }, links: { sources: ['lock'], schema: arr(LINK, 4) }, lead: LEAD },
  actions: ['navigate'], maxBytes: 4096, depth: 3 },
  cover_card: { record: 'cover', props: { image: { sources: ['lock'], required: true, schema: COVER.image }, title: { sources: ['lock'], required: true, schema: COVER.title },
    description: { sources: ['lock'], required: true, schema: COVER.description }, tags: { sources: ['lock'], schema: COVER.tags }, lead: LEAD },
  actions: ['navigate', 'ask'], maxBytes: 4096, depth: 2 },
  cover_carousel: { record: 'cover', multi: true, pick: 'many', maxRecords: 12, itemAsk: 'items', props: {
    items: { sources: ['lock'], required: true, schema: arr(obj({ id: S(64), ...COVER, link_id: S(64) }, ['id', 'image', 'title', 'description']), 12) },
    nav_labels: { sources: ['lock'], required: true, schema: obj({ previous: S(40), next: S(40) }, ['previous', 'next']) }, lead: LEAD },
  actions: ['navigate', 'ask'], maxBytes: 16384, depth: 4 },
  checklist_card: { record: 'checklist', props: { title: { sources: ['lock'], required: true, schema: S(80) },
    variant: { sources: ['lock'], required: true, schema: { type: 'string', maxLength: 20, enum: ['steps', 'for_not_for'] } },
    items: { sources: ['lock', 'session'], required: true, schema: arr(obj({ id: S(64), text: S(120), group: { type: 'string', maxLength: 10, enum: ['for', 'not_for'] }, done: { type: 'boolean' } }, ['id', 'text']), 12) },
    group_labels: { sources: ['lock'], schema: obj({ for: S(40), not_for: S(40) }, ['for', 'not_for']) },
    state_labels: { sources: ['lock'], schema: obj({ done: S(40), todo: S(40) }, ['done', 'todo']) } },
  actions: [], maxBytes: 4096, depth: 3 },
  community_card: { record: 'community', props: { name: { sources: ['lock'], required: true, schema: S(80) }, description: { sources: ['lock'], required: true, schema: S(300) },
    member_count: { sources: ['lock', 'bound'], schema: FIG, figure: true }, image: { sources: ['lock'], schema: IMAGE }, join: { sources: ['lock'], required: true, schema: obj({ label: S(80) }, ['label']) } },
  actions: ['navigate'], maxBytes: 4096, depth: 2 },
  calendar_card: { record: 'event', multi: true, props: {
    events: { sources: ['lock', 'bound'], required: true, figure: true, schema: arr(obj({ id: S(64), title: S(80), date: FIG, start: FIG, end: FIG,
      where: obj({ kind: { type: 'string', maxLength: 10, enum: ['place', 'online'] }, label: S(120), link_id: S(64) }, ['kind', 'label']) }, ['id', 'title', 'date', 'where']), 12) }, lead: LEAD },
  itemAsk: 'events', actions: ['navigate', 'ask'], maxBytes: 8192, depth: 4 },
  kanban_card: { record: 'board', props: {
    columns: { sources: ['lock', 'bound'], required: true, schema: arr(obj({ id: S(64), title: S(40), cards: arr(obj({ id: S(64), title: S(80), date: FIG, owner_role: S(40) }, ['id', 'title']), 10) }, ['id', 'title', 'cards']), 6) } },
  actions: [], maxBytes: 16384, depth: 6 },
});
export const RECORD_KINDS = Object.freeze(Object.keys(KIND_CONTRACTS));

// 1.4.0 session props of the hand-off card (SPEC 6.4.17, 14.1): the structured brief and the quotes it offers, computed
// by scripts/lib/brief.mjs and recomputed by G2 and G3 (CM-HANDOFF-010).
export const BRIEF_SCHEMA = obj({
  context: arr(obj({ id: S(64), value: S(64) }, ['id', 'value']), 10),
  intents: arr(S(64), 10),
  language: S(8),
  unresolved: arr(obj({ intent: S(64), fact: S(64), trigger: S(64), reason: { type: 'string', maxLength: 20, enum: ['no_facts', 'gap', 'refused', 'requested'] }, code: S(64) }, ['reason']), 10),
}, ['context', 'intents', 'language', 'unresolved']);
export const QUOTE_OPTIONS_SCHEMA = arr(obj({ turn: { type: 'integer', minimum: 0, maximum: 100000 }, text: S(300) }, ['turn', 'text']), 3);
// 1.5.0 (D-070): `summary_notice`, the approved line label.summary_attached, shown when a summary that cannot be removed
// is attached (escalation.payload.brief.summary_removable false).
const SESSION_PROPS = { handoff_card: { brief: BRIEF_SCHEMA, quote_options: QUOTE_OPTIONS_SCHEMA, summary_notice: S(200) } };

export function propSchema(def, comp, name) {
  if (def?.schema) return def.schema;
  if (isFactRowsBind(def)) return FACT_ROWS_SCHEMA;
  const c = comp && KIND_CONTRACTS[comp.kind]?.props?.[name];
  if (c) return c.schema;
  const sp = comp && SESSION_PROPS[comp.kind]?.[name];
  if (sp) return sp;
  return def?.source === 'lock' || def?.source === 'session' ? S(500) : undefined;
}

export function propsSchema(comp) {
  const properties = Object.fromEntries(Object.entries(comp.props ?? {}).map(([k, d]) => [k, propSchema(d, comp, k)]));
  return { type: 'object', additionalProperties: false, required: [], properties };
}
