// g0.mutations.mjs — planted one-line breaks of the G0 gate (CM-META-003, PLAN step 20).
//
// Each mutation is { id, file, from, to }: replacing `from` (which occurs exactly once in `file`) with `to` must make
// the G0 suite (node --test 'fixtures/lock/*.test.mjs') fail. `cm mutate --suite fixtures/lock/g0.mutations.mjs` runs
// them, one temp copy at a time; `cm mutate` runs every suite. Each break switches off one rule's check, so the rule's
// one-fault fixture stops firing.
export const GATE = 'G0';
const G0 = 'scripts/lib/g0.mjs';
export const MUTATIONS = [
  { id: 'flow001-off', file: G0, from: 'if (!r.has(n.id)) out.push(', to: 'if (false) out.push(' },
  { id: 'flow002-off', file: G0, from: "if (!edgeTarget(node, ev, { slots: {} })) out.push([`${ptr}/next`, `${state} has no edge", to: "if (false) out.push([`${ptr}/next`, `${state} has no edge" },
  { id: 'flow006-off', file: G0, from: 'if (c && !c.allowed_states.includes(state)) out.push(', to: 'if (false) out.push(' },
  { id: 'handoff001-off', file: G0, from: 'if (!node.human) out.push([ptr,', to: 'if (false) out.push([ptr,' },
  { id: 'repair001-off', file: G0, from: 'if (!node.repair) out.push([ptr,', to: 'if (false) out.push([ptr,' },
  { id: 'lock044-off', file: G0, from: "if (want !== ctx.bytes(s.locator).toString('utf8')) out.push(", to: 'if (false) out.push(' },
  { id: 'lock045-off', file: G0, from: 'if (web) out.push([`/sources/${i}`, `source ${s.id}: sources/${locator} is a captured web page', to: 'if (false) out.push([`/sources/${i}`, `source ${s.id}: sources/${locator} is a captured web page' },
  // PLAN step 61 (schema 1.6.0, D-307): cover_carousel, the cover record's link and the item ask
  // (fixtures/lock/carousel.test.mjs).
  { id: 'lock037-itemask-gesture-off', file: G0, from: 'if (a.gesture !== false) out.push([`${ptr}/actions/${ai}/gesture`', to: 'if (false) out.push([`${ptr}/actions/${ai}/gesture`' },
  { id: 'lock037-itemask-label-off', file: G0, from: 'else if (bad.length) out.push([`${ptr}/actions/${ai}/label_ref`', to: 'else if (false) out.push([`${ptr}/actions/${ai}/label_ref`' },
  { id: 'lock037-carousel-link-off', file: G0, from: 'if (a.link_ref || !linked) out.push(', to: 'if (false) out.push(' },
  { id: 'lock037-max-records-off', file: G0, from: 'if (k.maxRecords && (c.records ?? []).length > k.maxRecords) out.push(', to: 'if (false) out.push(' },
  { id: 'lock037-nav-labels-off', file: G0, from: "for (const key of ['label.previous', 'label.next']) if (!content.has(key)) out.push(", to: "for (const key of ['label.previous', 'label.next']) if (false) out.push(" },
  { id: 'lock004-record-link-off', file: G0, from: "['records/*/cards/*/date', 'facts'], ['records/*/link', 'links'],", to: "['records/*/cards/*/date', 'facts']," },
  { id: 'lock036-record-link-off', file: G0, from: '...(r.link ? [[`/records/${i}/link`, r.link]] : []), ', to: '' },
  // PLAN step 62 (schema 1.7.0, D-310): demo time presets (fixtures/lock/presets.test.mjs and the CM-LOCK-047* rows).
  { id: 'lock047-reset-off', file: G0, from: 'if (reset) out.push([ptr,', to: 'if (false) out.push([ptr,' },
  { id: 'lock047-undeclared-off', file: G0, from: 'if (!sw) out.push([`${ptr}/switches/${id}`', to: 'if (false) out.push([`${ptr}/switches/${id}`' },
  { id: 'lock047-value-off', file: G0, from: "else if (sw.type === 'boolean' ? typeof v !== 'boolean' : !(sw.values ?? []).includes(v)) out.push(", to: 'else if (false) out.push(' },
  { id: 'lock047-kind-off', file: G0, from: "if (c && c.kind !== 'confirm') out.push(", to: 'if (false) out.push(' },
  { id: 'lock047-collision-off', file: G0, from: 'if (other) out.push([at,', to: 'if (false) out.push([at,' },
  { id: 'lock047-crisis-off', file: G0, from: 'if (crisis) out.push([at,', to: 'if (false) out.push([at,' },
  { id: 'lock004-preset-off', file: G0, from: "['demo_presets/*/content_ref', 'content'],", to: '' },
  { id: 'lock007-preset-off', file: G0, from: '...(lock.demo_presets ?? []).map((x, i) => [`/demo_presets/${i}/recogniser`, x.recogniser]),', to: '' },
  { id: 'lock009-preset-off', file: G0, from: "'fact_topics', 'demo_presets']) dup(", to: "'fact_topics']) dup(" },
  // PLAN step 63 (schema 1.7.0, D-317): per-answer ratings (fixtures/lock/ratings.test.mjs and the CM-LOCK-048* rows).
  { id: 'lock048-kind-off', file: G0, from: "if (c.kind !== 'label') { out.push([ptr, `rating label", to: "if (false) { out.push([ptr, `rating label" },
  { id: 'lock048-superseded-off', file: G0, from: "if (sup.kind !== 'label') out.push(", to: "if (false) out.push(" },
  { id: 'lock048-superseded-figure-off', file: G0, from: 'if (f) { out.push([`${ptr}/text`, `${sup.key} carries the figure', to: 'if (false) { out.push([`${ptr}/text`, `${sup.key} carries the figure' },
  { id: 'lock048-figure-off', file: G0, from: 'if (f) { out.push([ptr, `rating label ${c.key} carries the figure', to: 'if (false) { out.push([ptr, `rating label ${c.key} carries the figure' },
  // D-320: fact cards (fixtures/lock/fact-cards.test.mjs and the CM-LOCK-049* rows).
  { id: 'fact-cards-off', file: 'scripts/lib/facts.mjs', from: 'out.push({ fact: row.id, tool: `show_${c.component}`, selected: c.record });', to: '' },
  { id: 'lock049-component-off', file: G0, from: "if (!comp) { out.push([`${ptr}/component`, `fact ${f.id} names card component", to: "if (!comp) { return; out.push([`${ptr}/component`, `fact ${f.id} names card component" },
  { id: 'lock049-kind-off', file: G0, from: "if (!Array.isArray(comp.records) || KIND_CONTRACTS[comp.kind]?.pick === 'many') {", to: "if (!Array.isArray(comp.records)) {" },
  { id: 'lock049-record-off', file: G0, from: "if (!comp.records.includes(c.record)) out.push([`${ptr}/record`", to: "if (false) out.push([`${ptr}/record`" },
  // D-326: thumbs-down reasons.
  { id: 'lock048-reasons-off', file: G0, from: "...(lock.ratings.reasons ?? []).map((r, i) => [r?.label_ref, `/ratings/reasons/${i}/label_ref`])];", to: '];' },
  { id: 'lock048-reason-share-off', file: G0, from: 'if (used.has(r?.label_ref)) out.push(', to: 'if (false) out.push(' },
  { id: 'lock048-reason-text-off', file: G0, from: '    sameTextReasons(lock, content, out);\n', to: '' },
  { id: 'lock048-reason-text-fold-off', file: G0, from: "const f = typeof text === 'string' ? matchFold(text, foldsFor(lock, lang)) : '';", to: "const f = typeof text === 'string' ? text : '';" },
  { id: 'lock004-reasons-off', file: G0, from: "['ratings/reasons/*/label_ref', 'content'],", to: '' },
  { id: 'lock009-reasons-off', file: G0, from: "dup(lock.ratings?.reasons, '/ratings/reasons');", to: '' },
  // D-324: component guidance (fixtures/lock/component-guidance.test.mjs and the CM-LOCK-050* rows).
  { id: 'lock050-figure-off', file: G0, from: 'if (f) out.push([ptr, `${what} carries the figure', to: 'if (false) out.push([ptr, `${what} carries the figure' },
  { id: 'lock050-link-off', file: G0, from: 'if (link) out.push([ptr, `${what} carries the', to: 'if (false) out.push([ptr, `${what} carries the' },
  { id: 'lock006-guidance-off', file: 'scripts/lib/lock-validate.mjs', from: " 'components/*/guidance/use_when', 'components/*/guidance/avoid_when',", to: '' },
  { id: 'derive-guidance-off', file: 'scripts/lib/derive/prompt.mjs', from: 'const lines = copy.guidance?.[c.id];', to: 'const lines = undefined;' },
  // D-324 fix round (E65-01 to E65-05): every language, the text checks, tool names, headings
  // (the external-es tests of fixtures/lock/component-guidance.test.mjs).
  { id: 'lock050-first-lang-only', file: G0, from: 'for (const lang of present) {', to: 'for (const lang of present.slice(0, 1)) {' },
  { id: 'lock050-en-profile-figures', file: G0, from: 'extractFigures(line, { profile, terms: figureTerms(lock, lang), allow })', to: "extractFigures(line, { profile: loadProfile('en'), terms: figureTerms(lock, lang), allow })" },
  { id: 'lock050-en-profile-links', file: G0, from: 'const link = findLinks(line, profile)[0];', to: "const link = findLinks(line, loadProfile('en'))[0];" },
  { id: 'lock050-copy-en-lines', file: 'scripts/lib/derive/copy.mjs', from: 'use_when: c.guidance.use_when[lang] ?? []', to: 'use_when: c.guidance.use_when.en ?? c.guidance.use_when[lang] ?? []' },
  { id: 'lock050-no-heading-throw', file: 'scripts/lib/derive/prompt.mjs', from: 'if (!g.useWhen || !g.avoidWhen) throw', to: 'if (false) throw' },
  { id: 'lock006-avoid-lang-off', file: 'scripts/lib/lock-validate.mjs', from: " 'components/*/guidance/avoid_when',", to: '' },
  { id: 'lock050-heading-finding-off', file: G0, from: 'if (g && !(g.useWhen && g.avoidWhen)) out.push(', to: 'if (false) out.push(' },
  { id: 'lock050-empty-lang-off', file: G0, from: 'for (const lang of present.filter((l) => !lists[l].length)) out.push(', to: 'for (const lang of []) out.push(' },
  { id: 'lock050-problems-off', file: G0, from: 'for (const p of voicePart.exampleProblems(lock, line, lang, { figures: false, cap: false })) out.push(', to: 'for (const p of []) out.push(' },
  { id: 'lock050-selfclaim-off', file: G0, from: 'if (self) out.push([ptr, `${what} makes the self-claim', to: 'if (false) out.push([ptr, `${what} makes the self-claim' },
  { id: 'lock050-claim-off', file: G0, from: 'if (claim) out.push([ptr, `${what} makes the completion claim', to: 'if (false) out.push([ptr, `${what} makes the completion claim' },
  { id: 'lock050-tool-unknown-off', file: G0, from: 'if (!tools.has(t)) out.push(', to: 'if (false) out.push(' },
  { id: 'lock050-nfkc-off', file: G0, from: 'line.normalize(\'NFKC\')', to: 'line' },
  { id: 'lock050-invisible-off', file: G0, from: ".replace(/\\p{Cf}/gu, '')", to: '' },
  { id: 'lock050-case-off', file: G0, from: 'const n = raw.toLowerCase();', to: 'const n = raw;' },
  { id: 'lock050-snake-name-off', file: G0, from: "...n.matchAll(/\\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\\b/g)", to: '' },
  // D-324 re-check (E65-12): the es lists, one heading, the lock's own self-claims (the es tests of component-guidance.test.mjs).
  { id: 'lock050-camel-off', file: G0, from: "for (const m of camel) named.add(", to: "for (const m of []) named.add(" },
  { id: 'lock050-pascal-off', file: G0, from: "raw.matchAll(/\\b[Ss][Hh][Oo][Ww][A-Z]", to: "raw.matchAll(/\\bshow[A-Z]" },
  { id: 'lock050-acronym-off', file: G0, from: ".replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')", to: '' },
  { id: 'lock050-caps-off', file: G0, from: "m[0] === m[0].toUpperCase() ? capsShowName(m[0], tools) :", to: "false ? null :" },
  { id: 'lock050-caps-match-off', file: G0, from: "return [...tools].find((t) => t.replace(/_/g, '') === flat) ?? flat;", to: 'return flat;' },
  { id: 'r65-claim-en-only', file: G0, from: 'findClaim(lock, line, lang)', to: "findClaim(lock, line, 'en')" },
  { id: 'r65-self-en-only', file: G0, from: 'selfClaimIn(line, selfClaims, lang, folds)', to: "selfClaimIn(line, selfClaims, 'en', foldsFor(lock, 'en'))" },
  { id: 'r65-problems-en-only', file: G0, from: 'exampleProblems(lock, line, lang, { figures: false, cap: false })', to: "exampleProblems(lock, line, 'en', { figures: false, cap: false })" },
  { id: 'r65-heading-one-enough', file: G0, from: 'if (g && !(g.useWhen && g.avoidWhen)) out.push(', to: 'if (g && !(g.useWhen || g.avoidWhen)) out.push(' },
  { id: 'r65-no-lock-self', file: G0, from: '...(lock.banned.self_claims?.[lang] ?? []),', to: '' },
  // D-328: next-step chips (fixtures/lock/next-chips.test.mjs and the CM-LOCK-051* rows).
  { id: 'lock051-declared-off', file: G0, from: "if (!comp) { out.push([ptr, `intent ${it.id} names next component", to: "if (!comp) { return; out.push([ptr, `intent ${it.id} names next component" },
  { id: 'lock051-kind-off', file: G0, from: "if (comp.kind !== 'option_chips') { out.push([ptr, `intent", to: "if (false) { out.push([ptr, `intent" },
  { id: 'lock051-state-off', file: G0, from: "if (!comp.allowed_states.includes('free')) { out.push([ptr, `intent", to: "if (false) { out.push([ptr, `intent" },
  { id: 'lock051-options-off', file: G0, from: "if (!Array.isArray(comp.options) || !comp.options.length) { out.push([ptr, `intent", to: "if (false) { out.push([ptr, `intent" },
  { id: 'lock051-back-off', file: G0, from: "const back = comp.options.find((o) => o.routes_to?.intent === it.id);", to: "const back = undefined;" },
  { id: 'lock051-refusal-off', file: G0, from: "if (refusal) { out.push([ptr, `intent", to: "if (false) { out.push([ptr, `intent" },
  { id: 'lock051-handler-off', file: G0, from: "if (!drawn.length) { out.push([ptr, `intent", to: "if (false) { out.push([ptr, `intent" },
  { id: 'lock051-bound-off', file: G0, from: "if (bound) { out.push([ptr, `intent", to: "if (false) { out.push([ptr, `intent" },
  { id: 'lock051-repeat-off', file: G0, from: "if (comp.repeat) { out.push([ptr, `intent", to: "if (false) { out.push([ptr, `intent" },
  { id: 'lock051-line-kind-off', file: G0, from: "|| ['crisis', 'wellbeing', 'handoff'].includes(kindOfLine(v.content_ref))", to: '' },
  // D-330 (F-132): next on an informational intent that nothing ever answers (fixtures/lock/next-chips.test.mjs).
  // D-331: a next another intent always wins (fixtures/lock/next-chips.test.mjs, CM-LOCK-051-shadow).
  { id: 'lock051-shadow-off', file: G0, from: 'const shadow = alwaysShadowed(lock, it);', to: 'const shadow = null;' },
  { id: 'lock051-shadow-win-off', file: G0, from: '      if (w?.id === it.id) return null;\n', to: '' },
  { id: 'lock051-shadow-tap-off', file: G0, from: '  if (lock.components.some(tapped)) return null;\n', to: '' },
  { id: 'lock051-shadow-own-off', file: G0, from: 'const recs = it.recogniser ? [it.recogniser] : ', to: 'const recs = ' },
  { id: 'lock051-inert-off', file: G0, from: 'if (!canOweNext(lock, it, drawn)) {', to: 'if (false) {' },
  { id: 'lock051-inert-tap-off', file: G0, from: "if (lock.components.some((c) => chipsInFree(c) && (c.options ?? []).some((o) => o.routes_to?.intent === it.id))) return true;", to: '' },
  { id: 'lock051-inert-topic-off', file: G0, from: 'return answers.some((v) => (v.topics ?? []).some((t) => selectable.has(t)));', to: 'return false;' },
  // E73 (evaluation round of step 73; fixtures/lock/next-chips.test.mjs, E73 tests).
  { id: 'lock051-deprecated-off', file: G0, from: 'if (it.deprecated) { out.push([ptr, `intent', to: 'if (false) { out.push([ptr, `intent' },
  { id: 'lock051-inert-free-off', file: G0, from: "const chipsInFree = (c) => c.kind === 'option_chips' && (c.allowed_states ?? []).includes('free');", to: "const chipsInFree = (c) => c.kind === 'option_chips';" },
  { id: 'lock051-inert-answers-off', file: G0, from: '  if (!answers.length) return false;\n  if (it.recogniser) return true;', to: '  if (it.recogniser) return true;' },
  { id: 'lock051-inert-tag-counted', file: G0, from: 'const selectable = new Set((lock.fact_topics ?? []).filter((ft) => ft.recogniser).map((ft) => ft.id));', to: 'const selectable = new Set((lock.fact_topics ?? []).filter((ft) => ft.recogniser || (ft.tags ?? []).some((t) => t.recogniser)).map((ft) => ft.id));' },
  { id: 'lock051-inert-intents-counted', file: G0, from: 'const selectable = new Set((lock.fact_topics ?? []).filter((ft) => ft.recogniser).map((ft) => ft.id));', to: 'const selectable = new Set([...(lock.fact_topics ?? []).filter((ft) => ft.recogniser).map((ft) => ft.id), ...lock.intents.filter((x) => x.recogniser && !x.deprecated).flatMap((x) => x.handler?.topics ?? [])]);' },
  { id: 'lock004-ratings-off', file: G0, from: "...RATING_REFS.map((k) => [`ratings/${k}`, 'content']),", to: '' },
];
