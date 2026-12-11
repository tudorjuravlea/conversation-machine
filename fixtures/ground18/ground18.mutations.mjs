// ground18.mutations.mjs — planted one-line breaks of the attribution gates and the phone layer (CM-META-003; PLAN step
// 54; SPEC 31.1 "Mutations": certainty window off by one).
//
// Each mutation is { id, file, from, to }: replacing `from` (which occurs exactly once in `file`) with `to` must make
// node --test 'fixtures/ground18/*.test.mjs' fail. `cm mutate --suite fixtures/ground18/ground18.mutations.mjs` runs them.
export const GATE = 'G2';
export const TESTS = ['fixtures/ground18/*.test.mjs'];
const CERT = 'scripts/lib/certainty.mjs';
const PART = 'scripts/lib/g2-attrib.mjs';
export const MUTATIONS = [
  { id: 'certainty-window-off-by-one', file: 'scripts/lib/markers.mjs', from: 'const before = words.filter((w) => w.end <= figure.start).slice(-3);', to: 'const before = words.filter((w) => w.end <= figure.start).slice(-2);' },
  { id: 'certainty-range-ignored', file: CERT, from: 'if (holdsRange(fact.certainty?.range, figures)) return true;', to: '' },
  { id: 'booster-ignored', file: CERT, from: '} else if (boosters.length) {', to: '} else if (false) {' },
  { id: 'softening-ignored', file: CERT, from: "if (soft.length) out.push({ rule: 'CM-GROUND-016'", to: "if (false) out.push({ rule: 'CM-GROUND-016'" },
  { id: 'attribution-source-ignored', file: CERT, from: 'x.certainty?.attribution?.source?.[lang] && containsPhrase(s, x.certainty.attribution.source[lang]));', to: 'x.certainty?.attribution?.source?.[lang]);' },
  { id: 'companion-anchor-anywhere', file: CERT, from: 'const ok = facts.some((x) => x.companions.every(', to: 'const ok = facts.some((x) => x.companions.some(' },
  { id: 'other-source-not-firm', file: CERT, from: 'other: otherHits.length > 0 || user,', to: 'other: user,' },
  { id: 'quote-length-five', file: CERT, from: '(q.inner.match(WORD) ?? []).length >= 4', to: '(q.inner.match(WORD) ?? []).length >= 5' },
  { id: 'content-phones-ignored', file: CERT, from: "...keys.flatMap((k) => findPhones(contentText(lock, k, lang) ?? '', profile).map((p) => p.value)),", to: '' },
  { id: 'binding-order-same-step', file: PART, from: 'e.step < k', to: 'e.step <= k' },
  { id: 'phones-read-as-figures', file: 'scripts/lib/textrules.mjs', from: 'const nt = blankPhones(t, profile);', to: 'const nt = t;' },
  { id: 'dates-read-as-phones', file: 'scripts/lib/links.mjs', from: 'if (digits.length < MIN_PHONE_DIGITS || DATE_OR_TIME.test(raw.trim())) continue;', to: 'if (digits.length < MIN_PHONE_DIGITS) continue;' },
  // PLAN step 57: phones out of the figure code everywhere (D-252), the show tool's quote sources (F-081), payloads.
  { id: 'guard-reads-phones', file: 'scripts/lib/guard.mjs', from: 'const fseg = blankPhones(seg, ctx.profile);', to: 'const fseg = seg;' },
  { id: 'content-licence-reads-phones', file: 'scripts/lib/licence.mjs', from: 'extractFigures(blankPhones(c.text[lang], profile), { profile, terms, allow })', to: 'extractFigures(c.text[lang], { profile, terms, allow })' },
  { id: 'g3-prop-phone-is-figure', file: 'scripts/lib/g3.mjs', from: 'let P = blankPhones(prepare(s), profile);', to: 'let P = prepare(s);' },
  { id: 'show-tool-phone-as-figure', file: 'scripts/lib/textrules.mjs', from: "if (profile && findPhones(value, profile).length) return { code: 'url-not-allowed', message: 'a phone number in model text' };", to: '' },
  { id: 'show-output-quote-source', file: CERT, from: "const given = (c) => c.tool === 'facts_lookup' || lock.tools.some((x) => x.id === c.tool);", to: 'const given = () => true;' },
  { id: 'g2-part-payload-dropped', file: 'scripts/lib/g2.mjs', from: 'f.level ?? ruleById(f.rule).level, f);', to: 'f.level ?? ruleById(f.rule).level);' },
  // PLAN step 59 (docs/reviews/M6-EVAL.md): magnitude suffixes, negated anchors, the replacement's subject and caveat.
  { id: 'magnitude-ignored', file: 'scripts/lib/figures.mjs', from: 'const factor = (mag.attached ?? {})[m[2]] ?? (mag.spaced ?? {})[m[2]];', to: 'const factor = 0;' },
  { id: 'anchor-negation-ignored', file: CERT, from: 'if (before.length === head.length) return true;', to: 'return true;' },
  { id: 'replacement-first-in-lock-order', file: CERT, from: '(sc[0] === bestScore[0] && sc[1] > bestScore[1])', to: 'false' },
  { id: 'replacement-without-companion-fact', file: CERT, from: 'const replacedWith = [statement, ...new Set(extra)].join(\' \');', to: 'const replacedWith = statement;' },
  { id: 'binding-order-off-after-nfkc', file: PART, from: '} else if (!originalOffsets(blankPhones(mt, actx.profile), a.P)) {', to: '} else if (a.P.length !== text.length) {' },
  { id: 'phone-day-first-date', file: 'scripts/lib/links.mjs', from: '|\\d{1,2}[-/.]\\d{1,2}[-/.](?:\\d{2}|\\d{4})', to: '' },
  { id: 'phone-grouped-thousands', file: 'scripts/lib/links.mjs', from: '|\\d{1,3}(?: \\d{3}){2,})$/;', to: ')$/;' },
  { id: 'quote-empty-pair-taken', file: 'scripts/lib/markers.mjs', from: 'if (!s.slice(i + hit.open.length, hit.closeAt).trim()) { i += hit.open.length; continue; }', to: '' },
  { id: 'link-payload-dropped', file: 'scripts/lib/textrules.mjs', from: ", payload: l.kind === 'email' ? 'email' : 'url' });", to: ' });' },
];
