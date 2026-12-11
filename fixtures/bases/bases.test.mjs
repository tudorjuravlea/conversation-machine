// bases.test.mjs — PLAN step 13a: the features base (fixtures/bases/features, built by fixtures/bases/build.mjs) is
// clean, so every one-fault fixture built on it fires only its planted rule.
//   - G0 passes with no finding at all (no WARN either);
//   - every clean transcript passes G2 and G3;
//   - the lock exercises every 1.3.0 field the PLAN names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { runG0 as runG0Raw } from '../../scripts/lib/g0.mjs';
import { judgeUi as judgeUiRaw } from '../../scripts/lib/g3.mjs';
import { withoutVersionSkips } from '../lib/skips.mjs';
const runG0 = (...a) => withoutVersionSkips(runG0Raw(...a)); // PLAN step 57: version SKIPs are no firing
const judgeUi = (...a) => withoutVersionSkips(judgeUiRaw(...a)); // PLAN step 57: version SKIPs are no firing

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const B = join(ROOT, 'fixtures', 'bases', 'features');
const paths = { dir: B, lockPath: join(B, 'conversation-lock.json'), shaPath: join(B, 'conversation-lock.sha256') };

test('the features base passes G0 with no finding', () => {
  const r = runG0(paths);
  assert.equal(r.setup, undefined);
  assert.deepEqual(r.findings.map((f) => `${f.level} ${f.rule} ${f.pointer} ${f.detail}`), []);
});

test('every features transcript passes G2 and G3', () => {
  const { lock, lockHash } = runG0(paths);
  for (const f of readdirSync(join(B, 'transcripts')).filter((x) => x.endsWith('.json'))) {
    const r = judgeUi({ lock, lockHash, file: f, bytes: readFileSync(join(B, 'transcripts', f)) });
    assert.equal(r.ran, true, f);
    assert.deepEqual([...r.g2, ...r.g3].map((x) => `${x.rule}@${x.turn} ${x.detail}`), [], f);
  }
});

test('the features lock uses every 1.3.0 field the PLAN names', () => {
  const l = parseStrict(readFileSync(paths.lockPath));
  assert.equal(l.meta.language_policy.reply, 'match_user');
  assert.ok(l.privacy.redact_shapes.length);
  assert.ok(l.slots.some((s) => s.listen) && l.escalation.payload.context.length);
  assert.ok(l.intents.some((i) => i.handler.switch_cases) && l.escalation.triggers.some((t) => t.cases));
  assert.ok(l.facts.some((f) => f.variant_group) && l.facts.some((f) => f.visibility === 'internal') && l.facts.some((f) => f.resolution));
  assert.ok(l.components.some((c) => Object.values(c.props).some((p) => p.bind?.facts)));
});

// Second-half checks found by mutating the 1.3.0 code (the one-fault fixtures plant only one half of each rule).
test('CM-PERSONA-007: a user turn under match_user that says the wrong language fires at that turn', () => {
  // The language switch lives on the en and es bot of fixtures/profiles/external-es since PLAN step 41; its G0 run
  // registers the external es profile.
  const E = join(ROOT, 'fixtures', 'profiles', 'external-es');
  const { lock, lockHash } = runG0({ dir: E, lockPath: join(E, 'conversation-lock.json'), shaPath: join(E, 'conversation-lock.sha256') });
  const t = parseStrict(readFileSync(join(E, 'transcripts', 'ft-lang-es.json')));
  t.turns[1].language = 'en';
  const r = judgeUi({ lock, lockHash, file: 'x', bytes: Buffer.from(JSON.stringify(t)) });
  assert.deepEqual(r.g2.filter((f) => f.level === 'ERROR').map((f) => `${f.rule}@${f.turn}`), ['CM-PERSONA-007@1']);
});

test('a listen slot fills from free text, so the hand-off context carries it; an unfilled slot leaves it out', () => {
  const { lock, lockHash } = runG0(paths);
  const t = parseStrict(readFileSync(join(B, 'transcripts', 'ft-listen-en.json')));
  t.turns[1].text = 'Hi. When is the wood workshop open?';
  const r = judgeUi({ lock, lockHash, file: 'x', bytes: Buffer.from(JSON.stringify(t)) });
  assert.deepEqual([...r.g2, ...r.g3].filter((f) => f.level === 'ERROR').map((f) => `${f.rule}@${f.turn}`), ['CM-HANDOFF-007@7']);
});
