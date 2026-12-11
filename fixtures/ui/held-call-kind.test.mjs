// held-call-kind.test.mjs — E69-14 (D-332): the CM-UI-025 check that a chips payload naming a call is a show call of those
// very chips (g3.mjs judgeNextChips, `holds`: same id AND tool `show_<component>`). Through the gates G2 refuses every
// transcript that would reach that line (a canned turn holding a show call), so G3 never runs on one and no fixture can
// pin it. This test calls judgeG3 directly on a G2-clean transcript and its replay, then plants the call after G2: the
// kind check is defence in depth, and the mutation `ui025-held-kind-off` (g3.mutations.mjs) must fail this test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalHash } from '../../scripts/lib/canonical.mjs';
import { judgeTranscript } from '../../scripts/lib/g2.mjs';
import { judgeG3, judgeUi } from '../../scripts/lib/g3.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = join(ROOT, 'fixtures', 'bases', 'features');
const tok = 'd'.repeat(64);

/** The clean ft-break-en run with ask_workshop declaring `next: start_options`, judged by G2, and the lock. */
function clean() {
  const lock = parseStrict(readFileSync(join(BASE, 'conversation-lock.json')));
  lock.intents.find((i) => i.id === 'ask_workshop').next = 'start_options';
  const t = parseStrict(readFileSync(join(BASE, 'transcripts', 'ft-break-en.json')));
  t.lockHash = canonicalHash(lock);
  const bytes = Buffer.from(JSON.stringify(t));
  const g2 = judgeTranscript({ lock, lockHash: t.lockHash, file: 'ft-break-en.json', bytes });
  assert.deepEqual(g2.findings.filter((f) => f.level === 'ERROR').map((f) => f.rule), [], 'the base is G2-clean');
  return { lock, g2, bytes };
}
/** Turn 2 (the canned closed-workshop line) gets the chips naming call tc-2-1, and holds tc-2-1 as a call of `tool`. */
function plant(lock, t, tool) {
  const c = lock.components.find((x) => x.id === 'start_options');
  const say = (key) => lock.approved_content.find((x) => x.key === key).text.en;
  t.turns[2].toolCalls.push({ id: 'tc-2-1', tool, by: 'model', input: {}, output: {} });
  t.turns[2].components.push({ instanceId: 'c-2-0', component: 'start_options', toolCallId: 'tc-2-1', input: {}, props: { options: c.options.map((o) => ({ id: o.id, label: say(o.label_ref) })) },
    a11y: { label: say(c.a11y.label_ref), role: c.a11y.role }, bindings: {}, actions: c.actions.map((a) => ({ id: a.id, label: say(a.label_ref), tokenHash: tok })) });
}
const forgedAt2 = (findings) => findings.filter((f) => f.level === 'ERROR' && f.rule === 'CM-UI-025' && f.turn === 2 && /not this turn's show_start_options call/.test(f.detail));

test('E69-14: chips that name a held call of another show are forged (CM-UI-025), judged by G3 directly', () => {
  const { lock, g2 } = clean();
  const t = structuredClone(g2.transcript);
  plant(lock, t, 'show_host_card');
  assert.equal(forgedAt2(judgeG3({ lock, file: 'x.json', transcript: t, replayed: g2.replayed })).length, 1);
});

test('E69-14: the same chips naming a held call of their own show are not forged: only the call\'s kind differs', () => {
  const { lock, g2 } = clean();
  const t = structuredClone(g2.transcript);
  plant(lock, t, 'show_start_options');
  assert.deepEqual(forgedAt2(judgeG3({ lock, file: 'x.json', transcript: t, replayed: g2.replayed })), []);
});

test('E69-14: through the gates, G2 refuses the planted transcript first, so G3 is skipped (why the check needs this test)', () => {
  const { lock, bytes } = clean();
  const t = parseStrict(bytes);
  plant(lock, t, 'show_host_card');
  const r = judgeUi({ lock, lockHash: t.lockHash, file: 'x.json', bytes: Buffer.from(JSON.stringify(t)) });
  assert.ok(r.g2.some((f) => f.level === 'ERROR'), 'G2 refuses a canned turn holding a model show call');
  assert.equal(r.ran, false);
});
