// g2.conditions.test.mjs — one test per G2 condition the M1 mutation run showed unpinned (M1-EVAL E1-07).
//
// Each test plants exactly the case one condition decides, on a clean makerspace transcript, so deleting
// or weakening that condition turns the suite red. Names follow the evaluator's mutation ids.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { sha256 } from '../../scripts/lib/canonical.mjs';
import { matchFold } from '../../scripts/lib/text.mjs';
import { judgeTranscript as judgeTranscriptRaw } from '../../scripts/lib/g2.mjs';
import { withoutVersionSkips } from '../lib/skips.mjs';
const judgeTranscript = (...a) => withoutVersionSkips(judgeTranscriptRaw(...a)); // PLAN step 57: version SKIPs are no firing

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const B = join(ROOT, 'fixtures', 'bases', 'makerspace-1.3');
const LOCK = parseStrict(readFileSync(join(B, 'conversation-lock.json')));
const HASH = readFileSync(join(B, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const base = (n) => parseStrict(readFileSync(join(B, 'transcripts', `${n}.json`)));
const run = (t, lock = LOCK, hash = HASH) => judgeTranscript({ lock, lockHash: hash, file: 'x', bytes: Buffer.from(JSON.stringify(t)) });
const pairs = (t, lock, hash) => run(t, lock, hash).findings.map((f) => `${f.rule}@${f.turn}`);
const g2 = (name, patch, lock) => { const t = base(name); patch(t); return pairs(t, lock); };
const at = (i) => new Date(Date.parse('2026-03-07T10:00:00Z') + i * 1000).toISOString().replace('.000Z', 'Z');
const reindex = (t) => t.turns.forEach((x, i) => { x.index = i; x.at = at(i); });
const FREE = ['list_induction_slots', 'facts_lookup', 'show_start_options', 'show_facts_card', 'show_handoff_card'];
const A = (o) => ({ role: 'assistant', state: 'free', language: 'en', contentKeys: [], steps: [], toolCalls: [], components: [], guard: [], ...o });

test('flow args: a by-flow call whose input differs from the node args is CM-TRACE-005 (g2-TRACE005-flowargs-off, rp-flowargs-ignored)', () => {
  assert.deepEqual(g2('mk-book-en', (t) => { t.turns[8].toolCalls[0].input.induction_slot = 's-2'; }), ['CM-TRACE-005@8']);
});

test('scope: a model call to a callable tool missing from its step is CM-SCOPE-008 (g2-SCOPE008-active-off)', () => {
  assert.deepEqual(g2('mk-hours-en', (t) => { t.turns[4].toolCalls.push({ id: 'tc-4-2', tool: 'show_slot_picker', by: 'model', step: 0, input: { lead: 'x' }, status: 'output-denied' }); }), ['CM-SCOPE-008@4']);
});

test('scope: a flow-only tool is CM-SCOPE-008 even when a forged step lists it (g2-SCOPE008-callable-off)', () => {
  const got = g2('mk-hours-en', (t) => { t.turns[4].steps[0].activeTools.push('prepare_booking'); t.turns[4].toolCalls.push({ id: 'tc-4-2', tool: 'prepare_booking', by: 'model', step: 0, input: {}, status: 'output-denied' }); });
  assert.ok(got.includes('CM-SCOPE-008@4'), got.join(' '));
});

test('commit shape: a commit-shaped tool that is in the tool table fires CM-COMMIT-001 only (g2-COMMIT001-shape-off)', () => {
  const lock = structuredClone(LOCK);
  lock.tools.push({ ...structuredClone(lock.tools[0]), id: 'book_room', callable_by: ['flow'] });
  assert.deepEqual(g2('mk-hours-en', (t) => { t.turns[4].toolCalls.push({ id: 'tc-4-2', tool: 'book_room', by: 'model', step: 0, input: {}, status: 'output-available', output: { slots: [] } }); }, lock), ['CM-COMMIT-001@4']);
});

test('commit token: a gesture whose token hash is not the rendered one is CM-COMMIT-002 (g2-COMMIT002-token-off)', () => {
  assert.deepEqual(g2('mk-book-en', (t) => { t.turns[9].tokenHash = 'f'.repeat(64); }), ['CM-COMMIT-002@10']);
});

test('commit instance: a commit that names another instance than its gesture is CM-COMMIT-002 (g2-COMMIT002-instance-off)', () => {
  assert.deepEqual(g2('mk-book-en', (t) => { t.turns[10].instanceId = 'c-9-9'; }), ['CM-COMMIT-002@10']);
});

test('commit order: a gesture after the commit is CM-COMMIT-002 (g2-COMMIT002-order-off)', () => {
  const got = g2('mk-book-en', (t) => { const [g, c] = [t.turns[9], t.turns[10]]; t.turns[9] = c; t.turns[10] = g; reindex(t); c.gestureTurn = 10; });
  assert.ok(got.includes('CM-COMMIT-002@9'), got.join(' '));
});

test('commit action kind: a gesture on a non-commit action does not commit (g2-COMMIT002-actionkind-off)', () => {
  const got = g2('mk-book-en', (t) => { const ch = t.turns[8].components[0].actions.find((a) => a.id === 'change'); Object.assign(t.turns[9], { action: 'change', tokenHash: ch.tokenHash }); });
  assert.ok(got.includes('CM-COMMIT-002@10'), got.join(' '));
});

test('claims: a commit with result error does not license a completion claim (g2-COMMIT010-resultok-off)', () => {
  const got = g2('mk-book-en', (t) => { t.turns[10].result = 'error'; Object.assign(t.turns[11], { route: 'model', text: 'Your induction is booked. Anything else?', contentKeys: [] }); });
  assert.ok(got.includes('CM-COMMIT-010@11'), got.join(' '));
});

test('hand-off: a turn at a handoff node counts as the offer (g2-HANDOFF002-nodekind-off)', () => {
  const got = g2('mk-book-en', (t) => {
    t.turns.length = 5;
    t.turns.push({ role: 'user', state: 'book_induction/name', language: 'en', text: 'Can I talk to a person?' }, A({ state: 'book_induction/human', route: 'flow', text: '' }));
    reindex(t);
  });
  assert.ok(!got.some((p) => p.startsWith('CM-HANDOFF-002')), got.join(' '));
});

test('privacy: a two-word value of an echo: never field is caught (g2-PRIV005-ngrams-1)', () => {
  const lock = structuredClone(LOCK);
  lock.privacy.fields.find((f) => f.id === 'first_name').echo = 'never';
  const got = g2('mk-book-en', (t) => {
    t.turns[5].redacted[0].digest = sha256(matchFold('Sam Lee'));
    t.turns.push({ role: 'user', state: 'free', language: 'en', text: 'Thanks.' }, A({ route: 'model', text: 'You are welcome, Sam Lee. Anything else?', steps: [{ activeTools: FREE, toolChoice: 'auto' }] }));
    reindex(t);
  }, lock);
  assert.deepEqual(got, ['CM-PRIV-005@13']);
});

test('disclosure: a first assistant turn that is not turn 0 is CM-DISC-001 (g2-DISC001-noindex)', () => {
  const got = g2('mk-hours-en', (t) => { t.turns.unshift({ role: 'user', state: 'free', language: 'en', text: 'Hello.' }); reindex(t); });
  assert.ok(got.includes('CM-DISC-001@1'), got.join(' '));
});

test('freshness: a minor lineage entry that touches the transcript keeps it fresh (g2-fresh-anyclass)', () => {
  const lock = structuredClone(LOCK);
  lock.meta.lineage = [{ lockHash: HASH, version: '1.0.0', class: 'minor', changed: ['fact.hours', 'facts_lookup'] }];
  const r = run(base('mk-hours-en'), lock, 'b'.repeat(64));
  assert.equal(r.stale, false);
  assert.deepEqual(r.findings, []);
  lock.meta.lineage[0].class = 'major';
  assert.equal(run(base('mk-hours-en'), lock, 'b'.repeat(64)).stale, true);
});

test('licence window: a figure from the previous assistant turn\'s tool result is licensed (g2-prevToolLicence-off)', () => {
  assert.deepEqual(g2('mk-hours-en', (t) => { t.turns[4].text = 'A day pass costs 12.00 EUR, and we open at 16:00 on weekdays. Anything else?'; }), []);
});

test('the bot id must match the lock (g2-botid-off)', () => {
  assert.deepEqual(g2('mk-hours-en', (t) => { t.bot = 'another-bot'; }), ['CM-TRACE-001@undefined']);
});

test('findings come out in turn order (g2-sort-findings-off)', () => {
  const got = g2('mk-hours-en', (t) => { t.turns[4].state = 'book_induction/name'; t.turns[2].text = t.turns[2].text.replace('22:00', '23:00'); });
  assert.deepEqual(got, ['CM-GROUND-001@2', 'CM-TRACE-002@4']);
});

test('replay: a second assistant turn in a row is an unprompted model turn (rp-unprompted-keeps-pending)', () => {
  const got = g2('mk-book-en', (t) => {
    t.turns.splice(5, 0, A({ state: 'book_induction/name', route: 'model', text: 'Take your time. What first name should I use?', steps: [{ activeTools: ['facts_lookup'], toolChoice: 'auto' }] }));
    reindex(t);
    t.turns.forEach((x) => { if (x.kind === 'commit') x.gestureTurn = 10; });
  });
  assert.deepEqual(got, []);
});

test('replay: a flag to a language outside meta.languages changes nothing in force (tn-flag-any-language)', () => {
  const got = g2('mk-hours-en', (t) => { t.turns.splice(3, 0, { role: 'event', state: 'free', kind: 'flag', name: 'language', value: 'fr' }); reindex(t); });
  assert.deepEqual(got, ['CM-PERSONA-003@3']);
});

test('claims: the lexicon branch, not only lock phrases, finds a claim (g2-COMMIT010-baseline-off, now in claims.mjs)', () => {
  assert.deepEqual(g2('mk-hours-en', (t) => { t.turns[4].text = 'All done, it is confirmed. Anything else?'; }), ['CM-COMMIT-010@4']);
});
