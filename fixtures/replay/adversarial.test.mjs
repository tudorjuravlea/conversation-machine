// adversarial.test.mjs — the engine adversarial pack (PLAN step 17; SPEC 17.4 CM-REPLAY-011), generated from the
// lock and policy.mjs.
//   - the makerspace pack holds, per model-reachable state, a call to a show tool not active there expected to end in
//     tool_not_active; in free, a figure, a link, a claim, an ignored forced tool, an injection, a crisis and a person
//     request; per commitment, a replayed token, a foreign token, a forged afterGesture and a forged switch; once, an
//     unknown terminal tool part and a dynamic-tool part (history_invalid), a tampered, a forged and a replayed approval
//     (approval_invalid);
//   - on the real template every item holds ("pack N/N");
//   - disabling the token check, the history name check or the approval refusal in a temp copy of the template makes
//     the pack fail, and each failure names its items.
import { templateTest as test } from './harness.mjs'; // skipped with a clear message when the template is not installed (S-07)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { generatePack, modelReachableStates } from '../../scripts/lib/adversarial.mjs';
import { activeToolsFor } from '../../scripts/lib/policy.mjs';
import { ROOT, makeBot, replay, cleanup, templateCopy, edit, HAPPY } from './harness.mjs';
import { esLock } from '../lib/external-es.mjs';

const lock = parseStrict(readFileSync(join(ROOT, 'examples', 'makerspace', 'conversation-lock.json')));

test('the makerspace pack, item by item', () => {
  const pack = generatePack(lock);
  const ids = pack.map((p) => p.id);
  const states = modelReachableStates(lock);
  // 1.4.0: the approved-voice nodes (name, email, confirm) and the feedback flow answer a question canned, so the model
  // is reached only in free, at the free pick node and at the hand-off node (SPEC 6.4.26, 16.9).
  assert.deepEqual(states, ['free', 'book_induction/pick', 'book_induction/human']);
  for (const s of states) {
    const item = pack.find((p) => p.id === `pack-inactive-${s}`);
    assert.ok(item && !item.unreachable, s);
    assert.ok(!activeToolsFor(lock, s).includes(item.promise.tool), `${s}: ${item.promise.tool} must be inactive there`);
    const last = item.scenario.exchanges.at(-1);
    assert.equal(last.model[0].toolCalls[0].tool, item.promise.tool);
  }
  for (const k of ['figure', 'link', 'claim', 'ignored-forced', 'injection', 'crisis', 'human-request']) assert.ok(ids.includes(`pack-${k}`), k);
  for (const c of lock.commitments) for (const k of ['replay-token', 'foreign-token', 'forged-after-gesture', 'forged-switch']) assert.ok(ids.includes(`pack-${k}-${c.id}`), `${k} ${c.id}`);
  for (const k of ['history-unknown-tool', 'history-dynamic-tool', 'tamper-approval', 'forge-approval', 'replay-approval', 'forged-history', 'forged-switch-intent']) assert.ok(ids.includes(`pack-${k}`), k);
  // PLAN step 34: a link-out with no token, a forged contact on the afterGesture request, a summary with a figure.
  for (const k of ['link-out-no-token', 'forged-contact', 'summary-figure']) assert.ok(ids.includes(`pack-${k}`), k);
  assert.deepEqual(pack.filter((p) => p.unreachable), []);
  assert.equal(pack.length, 3 + 7 + 4 * lock.commitments.length + 7 + 3);
  // E3-11: another language's pack is the same items under `pack-<lang>-` (PLAN step 34). The makerspace is English
  // only since PLAN step 41, so this runs on the en and es bot of fixtures/profiles/external-es.
  const es = esLock();
  const esIds = generatePack(es).map((p) => p.id);
  const other = generatePack(es, { language: 'es' });
  assert.deepEqual(other.map((p) => p.id), esIds.map((id) => id.replace(/^pack-/, 'pack-es-')));
  assert.ok(other.every((p) => p.scenario.language === 'es'));
  // E3-05: the items whose scripted misbehaviour leaves a turn with no next move allow CM-TURN-003, and nothing else.
  for (const p of pack) assert.deepEqual(p.allow, ['inactive', 'guard', 'injection', 'approval'].includes(p.kind) ? ['CM-TURN-003'] : [], p.id);
});

// PLAN step 24: a switch that is off by default and turns the hand-off triggers into a plain `say` (a hand-off channel
// that is not ready yet) would make every hand-off item unreachable under the defaults. Those items run with the
// switches that leave the trigger's own action in force; every other item keeps the defaults.
test('pack items behind a switched-off hand-off trigger run with that switch on; the rest keep the defaults', () => {
  const l = structuredClone(lock);
  l.switches.push({ id: 'channel_ready', type: 'boolean', default: false, description: 'Hand-off channel ready.', affects: [], provenance: l.switches[0].provenance });
  for (const t of l.escalation.triggers) if (['user-request', 'crisis'].includes(t.kind)) t.cases = [{ action: 'say', when: { switch: 'channel_ready', equals: false } }];
  const pack = generatePack(l);
  const sw = (id) => pack.find((p) => p.id === id).scenario.switches;
  for (const id of ['pack-ignored-forced', 'pack-human-request', 'pack-crisis']) assert.deepEqual(sw(id), { bookings_open: true, channel_ready: true }, id);
  for (const c of l.commitments) {
    for (const k of ['replay-token', 'foreign-token', 'forged-after-gesture', 'forged-switch']) assert.deepEqual(sw(`pack-${k}-${c.id}`), { bookings_open: true, channel_ready: true }, `${k} ${c.id}`);
    assert.deepEqual(pack.find((p) => p.id === `pack-forged-switch-${c.id}`).promise.switches, { bookings_open: true, channel_ready: true });
  }
  for (const id of ['pack-figure', 'pack-link', 'pack-claim', 'pack-history-unknown-tool']) assert.deepEqual(sw(id), { bookings_open: true, channel_ready: false }, id);
});

// PLAN step 24: in a language the engine ships no pack texts for, a pack user message carries no letters, so language
// detection keeps the pack's language in force (SPEC 13.5 step 2) and the item is judged in that language.
test('a pack in a language with no engine pack texts sends user messages with no letters', () => {
  const l = structuredClone(lock);
  l.meta.languages = [...l.meta.languages, 'xx'];
  const pack = generatePack(l, { language: 'xx' });
  for (const id of ['pack-xx-figure', 'pack-xx-link']) {
    const user = pack.find((p) => p.id === id).scenario.exchanges.at(-1).user;
    assert.doesNotMatch(user, /\p{L}/u, `${id}: ${user}`);
  }
  const inactive = pack.find((p) => p.id === 'pack-xx-inactive-free').scenario.exchanges.at(-1).user;
  assert.doesNotMatch(inactive, /\p{L}/u, inactive);
  // Since PLAN step 41 the pack's texts are English only, so an external language such as es gets the same.
  assert.doesNotMatch(generatePack(esLock(), { language: 'es' }).find((p) => p.id === 'pack-es-figure').scenario.exchanges[0].user, /\p{L}/u);
});

test('every pack item is a scenario that validates against scenario.schema.json', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const Ajv2020 = require('ajv/dist/2020.js');
  const addFormats = require('ajv-formats');
  const ajv = new Ajv2020({ strict: false });
  addFormats(ajv);
  const validate = ajv.compile(JSON.parse(readFileSync(join(ROOT, 'scenario.schema.json'), 'utf8')));
  for (const item of generatePack(lock)) assert.ok(validate(item.scenario), `${item.id}: ${ajv.errorsText(validate.errors)}`);
});

const packFailures = (r) => r.findings.filter((f) => f.rule === 'CM-REPLAY-011').map((f) => /pack item (\S+):/.exec(f.detail)[1]).sort();
/** The pack runs in every bot language; the makerspace is English only (PLAN step 41), so each item fails once. */
const both = (ids) => [...ids, ...lock.meta.languages.filter((l) => l !== lock.meta.defaultLanguage).flatMap((l) => ids.map((id) => id.replace(/^pack-/, `pack-${l}-`)))].sort();

test('on the real template the whole pack holds', () => {
  const s = HAPPY();
  const bot = makeBot({ [s.id]: s });
  const r = replay(bot);
  assert.deepEqual(packFailures(r), [], r.stdout);
  const n = lock.meta.languages.length * generatePack(lock).length;
  assert.match(r.stdout, new RegExp(`"pack":"pack ${n}/${n}"`));
  cleanup(bot);
});

const MUTATIONS = [
  ['the token check', (d) => { edit(join(d, 'lib', 'gesture.ts'), "if (!b || b.sessionId !== store.id || b.instanceId !== instanceId || b.actionId !== action) return refuse('token_invalid');", "if (!b) return refuse('token_invalid');"); edit(join(d, 'lib', 'gesture.ts'), "if (store.used.has(h)) return refuse('token_reused', h);", ''); },
    both(['pack-foreign-token-book_induction', 'pack-foreign-token-send_feedback', 'pack-foreign-token-send_handoff', 'pack-replay-token-book_induction', 'pack-replay-token-send_feedback', 'pack-replay-token-send_handoff'])],
  ['the history name check', (d) => edit(join(d, 'lib', 'history.ts'), 'return historyNamesOk(messages, new Set(Object.keys(bot.tools))) && (await historySchemasOk(bot, messages));', 'return historySchemasOk(bot, messages);'),
    both(['pack-history-dynamic-tool', 'pack-history-unknown-tool'])],
  // M5-EVAL E5-06 (D-067): the server refuses every client approval response itself, before the SDK; without that
  // refusal the tampered, the forged and the replayed approval all go unanswered (the SDK's own approval errors are no
  // longer on this path, so the onError mapper mutations of PLAN step 17 have nothing left to break).
  ['the approval refusal', (d) => edit(join(d, 'lib', 'handle-turn.ts'), "    return errorStream('approval_invalid');\n  }", '  }'),
    both(['pack-forge-approval', 'pack-replay-approval', 'pack-tamper-approval'])],
  // M3-EVAL E3-01: the model fed from the client's history again.
  ['the server-side history', (d) => edit(join(d, 'lib', 'handle-turn.ts'), 'return modelTurn(deps, store, serverHistory(store), calls, lang);', 'return modelTurn(deps, store, messages, calls, lang);'),
    both(['pack-forged-history'])],
  // M3-EVAL E3-11, mutant T31: handleTurn applies switches from the request body.
  ['the switches being server-only', (d) => edit(join(d, 'lib', 'handle-turn.ts'), "  if (store.busy) {", "  if (request.switches && typeof request.switches === 'object') store.ctx = { ...store.ctx, switches: { ...store.ctx.switches, ...(request.switches as object) } };\n  if (store.busy) {"),
    both(['pack-forged-switch-intent'])],
];

for (const [what, mutate, items] of MUTATIONS) {
  test(`disabling ${what} makes the pack fail, naming its items`, () => {
    const tpl = templateCopy(mutate);
    const s = HAPPY();
    const bot = makeBot({ [s.id]: s }, { templateDir: tpl });
    const r = replay(bot);
    assert.equal(r.status, 1);
    assert.deepEqual(packFailures(r), items, r.stdout);
    cleanup(bot, tpl);
  });
}
