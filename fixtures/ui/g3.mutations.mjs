// g3.mutations.mjs — planted one-line breaks of the G3 gate (CM-META-003, PLAN steps 11 and 20).
//
// Each mutation is { id, file, from, to }: replacing `from` (which occurs exactly once in `file`) with `to`
// must make the G3 suite fail. `node fixtures/ui/g3.mutations.mjs` applies each one to a temporary copy of the
// repository and runs `node --test 'fixtures/ui/*.test.mjs'` there; it never touches this tree. The listing
// itself is checked by g3.mutations.test.mjs (every `from` applies exactly once). Exit: 0 all killed, 1 a
// mutation survived, 2 could not run.
import { readFileSync, writeFileSync, symlinkSync } from 'node:fs';
import { tempDir, removeTempDir, copyTree } from '../lib/tmp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const G3 = 'scripts/lib/g3.mjs';
export const MUTATIONS = [
  { id: 'ui002-off', file: G3, from: "if (!comp.allowed_states.includes(state)) F('CM-UI-002'", to: "if (false) F('CM-UI-002'" },
  { id: 'ui003-fold-off', file: G3, from: 'const why = folded !== s ?', to: 'const why = false ?' },
  { id: 'ui003-claim-off', file: G3, from: 'const claim = findClaim(lock, s, lang, committed);', to: 'const claim = null;' },
  { id: 'ui002-showcall-off', file: G3, from: "if (!call || call.tool !== want) F('CM-UI-002'", to: "if (false) F('CM-UI-002'" },
  { id: 'ui011-showprops-off', file: G3, from: "else if (canonicalize(call.output.props ?? null) !== canonicalize(props)) F('CM-UI-011'", to: "else if (false) F('CM-UI-011'" },
  { id: 'ui013-a11y-off', file: G3, from: "if (p.a11y.label !== label) F('CM-UI-013'", to: "if (false) F('CM-UI-013'" },
  { id: 'ui016-lookalike-off', file: G3, from: "if (look) { F('CM-UI-016'", to: "if (false) { F('CM-UI-016'" },
  { id: 'handoff003-values-off', file: G3, from: "else if (values.length) why = values.join('; ');", to: '' },
  { id: 'ui004-count-off', file: G3, from: 'if (list.length > cap || long) F(', to: 'if (long) F(' },
  { id: 'ui006-off', file: G3, from: 'if (optionBearing > 1) F(', to: 'if (optionBearing > 2) F(' },
  { id: 'ui010-off', file: G3, from: "const emptyName = !p.a11y.label.trim() || p.actions.some((a) => !String(a.label).trim());", to: "const emptyName = p.actions.some((a) => !String(a.label).trim());" },
  { id: 'ui011-off', file: G3, from: 'if (!propsValidator(comp)(props)) {', to: 'if (false) {' },
  { id: 'ui012-input-off', file: G3, from: "if (name in (p.input ?? {})) F('CM-UI-012'", to: "if (false) F('CM-UI-012'" },
  { id: 'ui012-binding-off', file: G3, from: "else if (!p.bindings[name]) F('CM-UI-012'", to: "else if (false) F('CM-UI-012'" },
  { id: 'ui013-value-off', file: G3, from: "else if (!def.bind.facts && canonicalize(getPointer(call.output, b.pointer) ?? null) !== canonicalize(props[name] ?? null)) why", to: 'else if (false) why' },
  { id: 'ui018-off', file: G3, from: "if (canonicalize(rows) !== canonicalize(props[name] ?? null)) F('CM-UI-018'", to: "if (false) F('CM-UI-018'" },
  { id: 'handoff007-context-off', file: G3, from: "else if (wrong) F('CM-HANDOFF-007'", to: "else if (false) F('CM-HANDOFF-007'" },
  { id: 'ui014-undeclared-off', file: G3, from: "if (!decl) F('CM-UI-014'", to: "if (!decl) {} else if (false) F('CM-UI-014'" },
  { id: 'ui014-token-off', file: G3, from: "else if (!/^[0-9a-f]{64}$/.test(a.tokenHash ?? '') && decl.kind !== 'navigate') F(", to: 'else if (false) F(' },
  { id: 'ui015-items-off', file: G3, from: 'const big = arrays(props).find((a) => a.length > caps.max_items);', to: 'const big = null;' },
  { id: 'ui016-off', file: G3, from: 'if (bad) { F(\'CM-UI-016\'', to: 'if (false) { F(\'CM-UI-016\'' },
  { id: 'ui017-off', file: G3, from: "if (markup) F('CM-UI-017'", to: "if (false) F('CM-UI-017'" },
  { id: 'ground003-off', file: G3, from: "if (figs.length) F('CM-GROUND-003'", to: "if (false) F('CM-GROUND-003'" },
  { id: 'handoff003-missing-off', file: G3, from: "if (missing.length) why = `the payload lacks", to: "if (false) why = `the payload lacks" },
  { id: 'ui024-off', file: G3, from: "if (repeatBlocks(repeat, at, userTurns)) F('CM-UI-024'", to: "if (false) F('CM-UI-024'" },
  { id: 'ui024-denied-counted', file: 'scripts/lib/policy.mjs', from: "c.tool.startsWith('show_') && c.status === 'output-available'", to: "c.tool.startsWith('show_')" },
  { id: 'ui024-unshown-counted', file: 'scripts/lib/policy.mjs', from: '&& c.output?.shown === true && !isForcedCall(turn, c);', to: '&& !isForcedCall(turn, c);' },
  { id: 'ui024-forced-counted', file: 'scripts/lib/policy.mjs', from: '&& c.output?.shown === true && !isForcedCall(turn, c);', to: '&& c.output?.shown === true;' },
  { id: 'ui024-by-ignored', file: 'scripts/lib/policy.mjs', from: "export const isModelShow = (turn, c) => c.by === 'model' && c.tool", to: 'export const isModelShow = (turn, c) => c.tool' },
  { id: 'ui024-sameturn-off', file: G3, from: 'const at = shownAt.get(id) ?? [];', to: 'const at = (shownAt.get(id) ?? []).filter((a) => a < userTurns);' },
  { id: 'ui024-denial-off', file: G3, from: "if (!did || !comps.get(did)?.repeat || isForcedCall(turn, c) || !earlier)", to: 'if (false)' },
  { id: 'ui024-denial-norepeat', file: G3, from: '!did || !comps.get(did)?.repeat || isForcedCall', to: '!did || isForcedCall' },
  { id: 'ui024-denial-window', file: G3, from: 'repeatBlocks(comps.get(did)?.repeat, shownAt.get(did) ?? [], userTurns) ||', to: '(shownAt.get(did) ?? []).length > 0 ||' },
  { id: 'ui024-denial-forced', file: G3, from: '|| isForcedCall(turn, c) || !earlier)', to: '|| !earlier)' },
  { id: 'ui024-denial-first', file: G3, from: '|| isForcedCall(turn, c) || !earlier)', to: '|| isForcedCall(turn, c))' },
  { id: 'ui024-denial-any-step', file: G3, from: "x.tool === c.tool && x.step === c.step && x.status !== 'output-denied'", to: 'x.tool === c.tool' },
  { id: 'ui024-window-edge', file: 'scripts/lib/policy.mjs', from: 'return atList.some((a) => now - a <= repeat.not_within_turns);', to: 'return atList.some((a) => now - a < repeat.not_within_turns);' },
  { id: 'ui024-once-off', file: 'scripts/lib/policy.mjs', from: "if (repeat.once_per === 'session') return true;", to: "if (repeat.once_per === 'session') return false;" },
  { id: 'g3-runs-after-g2-fail', file: G3, from: "if (g2.some((f) => f.level === 'ERROR')) {", to: 'if (false) {' },
  // PLAN step 61 (schema 1.6.0, D-307): cover_carousel (fixtures/ui/carousel.test.mjs).
  { id: 'ui022-carousel-off', file: G3, from: 'if (items.length > 12 || new Set(items.map((x) => x?.id)).size !== items.length) structure =', to: 'if (false) structure =' },
  { id: 'cards-carousel-selected-off', file: 'scripts/lib/cards.mjs', from: '|| new Set(selected).size !== selected.length || selected.some((id) => !ids.includes(id))) return [];', to: ') return [];' },
  { id: 'ui020-shared-url-first-only', file: G3, from: 'const link = same.find((l) => l.alt?.[lang] === img.alt) ?? same[0];', to: 'const link = same[0];' },
  // D-328: next-step chips (fixtures/ui/next-chips.test.mjs and the CM-UI-025* rows).
  { id: 'ui025-missing-off', file: G3, from: "if (!got.length) F('CM-UI-025'", to: "if (false) F('CM-UI-025'" },
  { id: 'ui025-undeclared-off', file: G3, from: 'else if (got.length && !ownOptions) {', to: 'else if (false) {' },
  { id: 'ui025-instance-off', file: G3, from: "else if (got.length > 1 || got[0].component !== next) F('CM-UI-025'", to: "else if (false) F('CM-UI-025'" },
  { id: 'ui025-own-options-off', file: G3, from: 'const ownOptions = turn.components.some(', to: 'const ownOptions = false && turn.components.some(' },
  { id: 'ui025-hand-off-card-off', file: G3, from: "const card = turn.components.some((p) => kindOf(p) === 'handoff_card');", to: 'const card = false;' },
  { id: 'ui025-model-call-less-off', file: G3, from: "&& state === 'free' && p.component === r.turns[i].pending?.next;", to: "&& state === 'free';" },
  { id: 'next-chips-owed-off', file: 'scripts/lib/transition.mjs', from: "  ctx.pending.next = intent.next;", to: "  if (false) ctx.pending.next = intent.next;" },
  { id: 'next-chips-crisis-off', file: 'scripts/lib/transition.mjs', from: "if (!intent.next || ctx.state !== 'free' || ctx.crisis) return;", to: "if (!intent.next || ctx.state !== 'free') return;" },
  { id: 'next-chips-state-off', file: 'scripts/lib/transition.mjs', from: "if (!intent.next || ctx.state !== 'free' || ctx.crisis) return;", to: "if (!intent.next || ctx.crisis) return;" },
  { id: 'stale-chips-tap-off', file: 'scripts/lib/transition.mjs', from: "if (!comp.allowed_states.includes(ctx.state)) { ctx.errors.push(`gesture on", to: "if (false) { ctx.errors.push(`gesture on" },
  { id: 'next-chips-switch-off', file: 'scripts/lib/transition.mjs', from: "if (h?.switch && h.switch_off && ctx.switches?.[h.switch] === false) return;", to: "if (false) return;" },
  // D-330: chips after a facts-answered turn (fixtures/ui/next-chips.test.mjs, D-330 tests).
  { id: 'next-chips-facts-off', file: 'scripts/lib/transition.mjs', from: '  if (answered) nextChips(lock, ctx, answered, text);', to: '' },
  { id: 'next-chips-facts-own-off', file: 'scripts/lib/transition.mjs', from: '  if (own) return own.next && answer(own) ? own : null;\n', to: '' },
  { id: 'next-chips-facts-recogniser-off', file: 'scripts/lib/transition.mjs', from: 'informational.filter((i) => i.next && !i.recogniser)', to: 'informational.filter((i) => i.next)' },
  { id: 'next-chips-facts-switched-off', file: 'scripts/lib/transition.mjs', from: "return h?.kind === 'answer' && !(h.switch && h.switch_off && switches?.[h.switch] === false) ? h : null;", to: "return h?.kind === 'answer' ? h : null;" },
  { id: 'gesture-tapped-off', file: 'scripts/lib/transition.mjs', from: '{ ctx.pending.tapped = opt.routes_to.intent; return', to: '{ return' },
  // E73 (evaluation round of step 73; fixtures/ui/next-chips.test.mjs, E73 tests).
  { id: 'e73-deprecated-counted', file: 'scripts/lib/transition.mjs', from: "(lock.intents ?? []).filter((i) => i.kind === 'informational' && !i.deprecated);", to: "(lock.intents ?? []).filter((i) => i.kind === 'informational');" },
  { id: 'e73-any-kind', file: 'scripts/lib/transition.mjs', from: "(lock.intents ?? []).filter((i) => i.kind === 'informational' && !i.deprecated);", to: "(lock.intents ?? []).filter((i) => !i.deprecated);" },
  { id: 'e73-own-last', file: 'scripts/lib/transition.mjs', from: '.sort((x, y) => x.at - y.at || x.k - y.k)', to: '.sort((x, y) => x.at - y.at || y.k - x.k)' },
  { id: 'e73-own-claim-off', file: 'scripts/lib/transition.mjs', from: 'if (own) return own.next && answer(own) ? own : null;', to: 'if (own?.next && answer(own)) return own;' },
  { id: 'e73-topics-first', file: 'scripts/lib/transition.mjs', from: '    if (m?.hit) out.set(ft.id, m.at);', to: '    if (m?.hit && !out.size) out.set(ft.id, m.at);' },
  { id: 'e73-tag-counted', file: 'scripts/lib/transition.mjs', from: 'const m = ft.recogniser ? matchRecogniser(ft.recogniser, text, language, folds) : null;', to: 'const m = [ft.recogniser, ...(ft.tags ?? []).map((t) => t.recogniser)].filter(Boolean).map((r) => matchRecogniser(r, text, language, folds)).find((x) => x.hit) ?? null;' },
  { id: 'e73-tapped-carried', file: 'scripts/lib/transition.mjs', from: "  ctx.pending = freshPending(recognised, 'user');", to: "  ctx.pending = { ...freshPending(recognised, 'user'), tapped: ctx0.pending?.tapped };" },
  // D-331 (F-133, covered options, the user's words break a tie; fixtures/ui/next-chips.test.mjs, F-133 and D-331 tests).
  { id: 'f133-navigate-off', file: 'scripts/lib/transition.mjs', from: "  if (act?.kind === 'navigate') { touch(ctx, 'components', componentId); return ctx; }\n", to: '' },
  { id: 'd331-omit-off', file: 'scripts/lib/transition.mjs', from: '    if (ts.length && ts.every((t) => covered.has(t))) omit.push(o.id);\n', to: '' },
  { id: 'd331-omit-some', file: 'scripts/lib/transition.mjs', from: 'if (ts.length && ts.every((t) => covered.has(t)))', to: 'if (ts.some((t) => covered.has(t)))' },
  { id: 'd331-omit-text-off', file: 'scripts/lib/transition.mjs', from: '...answerTopics(intent), ...textTopics(lock, text, ctx.language)]', to: '...answerTopics(intent)]' },
  { id: 'd331-omit-own-off', file: 'scripts/lib/transition.mjs', from: 'new Set([...answerTopics(intent), ', to: 'new Set([' },
  { id: 'd331-omit-all-kept', file: 'scripts/lib/transition.mjs', from: '  if (chips && omit.length === (chips.options ?? []).length) return;\n', to: '' },
  { id: 'd331-order-off', file: 'scripts/lib/transition.mjs', from: '.sort((x, y) => x.at - y.at || x.k - y.k)', to: '.sort((x, y) => x.k - y.k)' },
  { id: 'd331-ui013-omit-off', file: G3, from: '? r.turns[i].pending?.nextOmit ?? [] : [];', to: '? [] : [];' },
  { id: 'ui025-held-kind-off', file: G3, from: 'c.id === p.toolCallId && c.tool === `show_${p.component}`', to: 'c.id === p.toolCallId' },
  { id: 'ui025-forged-off', file: G3, from: "for (const p of turn.components.filter(forged)) F('CM-UI-025'", to: "for (const p of []) F('CM-UI-025'" },
  { id: 'ui025-model-input-off', file: G3, from: "if (Object.keys(p.input ?? {}).length || model.length) F('CM-UI-025'", to: "if (false) F('CM-UI-025'" },
  { id: 'ui025-refusal-off', file: G3, from: "const refusal = (turn.contentKeys ?? []).find((k) => shaped.has(k));", to: "const refusal = undefined;" },
  { id: 'ui025-free-guard-off', file: G3, from: "if (state === 'free') judgeNextChips(", to: "if (true) judgeNextChips(" },
  { id: 'cards-item-ask-literal-off', file: 'scripts/lib/cards.mjs', from: 'replace(ITEM_PLACEHOLDER, () => String(title))', to: 'replace(ITEM_PLACEHOLDER, String(title))' },
];

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let survived = 0;
  for (const m of MUTATIONS) {
    const dir = tempDir('cm-g3-mut-');
    try {
      for (const d of ['bin', 'scripts', 'references', 'fixtures', 'examples', 'package.json', 'transcript.schema.json', 'conversation-lock.schema.json', 'scenario.schema.json', 'docs']) copyTree(join(ROOT, d), join(dir, d));
      symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
      const p = join(dir, m.file);
      const src = readFileSync(p, 'utf8');
      if (src.split(m.from).length !== 2) { process.stdout.write(`${m.id}\tNOAPPLY\n`); process.exitCode = 2; continue; }
      writeFileSync(p, src.replace(m.from, m.to));
      const r = spawnSync(process.execPath, ['--test', 'fixtures/ui/*.test.mjs'], { cwd: dir, encoding: 'utf8' });
      const verdict = r.status === 0 ? 'SURVIVED' : 'killed';
      if (r.status === 0) survived++;
      process.stdout.write(`${m.id}\t${verdict}\n`);
    } finally {
      removeTempDir(dir);
    }
  }
  if (survived && !process.exitCode) process.exitCode = 1;
}
