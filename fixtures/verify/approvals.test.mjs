// approvals.test.mjs — PLAN step 19: approvals of golden transcripts and the verify status (SPEC 6.2, 18).
//
// Pure tests of scripts/lib/approvals.mjs: CM-APPROVE-001 (origin, hash, freshness, touched-set revocation), the
// coverage of a transcript, and the status rules. The verify CLI is tested in verify.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from '../../scripts/lib/canonical.mjs';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { checkApprovals, coverageOf, computeStatus, approvalFreshness } from '../../scripts/lib/approvals.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MK = join(ROOT, 'examples', 'makerspace');
const LOCK = parseStrict(readFileSync(join(MK, 'conversation-lock.json')));
const HASH = readFileSync(join(MK, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const OLD = 'a'.repeat(64);

// A recorded-live transcript built from the hand-written booking transcript (only the envelope changes).
function live(id = 'mk-book-en', mutate = (t) => t) {
  const t = parseStrict(readFileSync(join(MK, 'transcripts', `${id}.json`)));
  t.origin = 'recorded-live';
  t.app = { manifestHash: 'b'.repeat(64) };
  const out = mutate(t);
  return { transcript: out, bytes: Buffer.from(JSON.stringify(out)) };
}
const approval = (file, f, extra = {}) => ({
  file, sha256: sha256(f.bytes), origin: f.transcript.origin, lockHash: HASH,
  touched: { content: ['disclosure.ai'] }, approved_by_role: 'Membership coordinator', date: '2026-12-01', ...extra,
});
const clean = (touched = {}) => ({ judged: true, clean: true, touched });

test('approving a hand-written transcript fires CM-APPROVE-001 (ERROR); so does a replay transcript', () => {
  for (const origin of ['hand-written', 'replay']) {
    const f = live('mk-book-en', (t) => ({ ...t, origin }));
    const r = checkApprovals({ lock: LOCK, lockHash: HASH, approvals: [approval('transcripts/x.json', f)], files: { 'transcripts/x.json': { ...f, g2: clean() } } });
    assert.equal(r.valid.length, 0);
    assert.equal(r.findings.length, 1);
    assert.equal(r.findings[0].rule, 'CM-APPROVE-001');
    assert.equal(r.findings[0].level, 'ERROR');
    assert.match(r.findings[0].detail, new RegExp(origin));
  }
});

test('an approval record that says recorded-live does not override the transcript\'s own origin', () => {
  const f = live('mk-book-en', (t) => ({ ...t, origin: 'hand-written' }));
  const a = approval('transcripts/x.json', f, { origin: 'recorded-live' });
  const r = checkApprovals({ lock: LOCK, lockHash: HASH, approvals: [a], files: { 'transcripts/x.json': { ...f, g2: clean() } } });
  assert.equal(r.valid.length, 0);
  assert.equal(r.findings[0].level, 'ERROR');
});

test('a recorded-live transcript with a matching hash, under the current lock, is a valid golden', () => {
  const f = live();
  const r = checkApprovals({ lock: LOCK, lockHash: HASH, approvals: [approval('transcripts/x.json', f)], files: { 'transcripts/x.json': { ...f, g2: clean() } } });
  assert.deepEqual(r.findings, []);
  assert.deepEqual(r.valid, ['transcripts/x.json']);
});

test('editing an approved transcript revokes its approval (WARN, the golden no longer counts)', () => {
  const f = live();
  const a = approval('transcripts/x.json', f);
  const edited = live('mk-book-en', (t) => { t.turns[0].at = '2026-03-07T10:00:00.5Z'; return t; });
  const r = checkApprovals({ lock: LOCK, lockHash: HASH, approvals: [a], files: { 'transcripts/x.json': { ...edited, g2: clean() } } });
  assert.deepEqual(r.valid, []);
  assert.equal(r.findings.length, 1);
  assert.equal(r.findings[0].level, 'WARN');
  assert.match(r.findings[0].detail, /sha256/);
});

test('a golden that fails G2 or G3 in this run, or is missing, does not count', () => {
  const f = live();
  const a = approval('transcripts/x.json', f);
  const failing = checkApprovals({ lock: LOCK, lockHash: HASH, approvals: [a], files: { 'transcripts/x.json': { ...f, g2: { judged: true, clean: false, touched: {} } } } });
  assert.deepEqual(failing.valid, []);
  const missing = checkApprovals({ lock: LOCK, lockHash: HASH, approvals: [a], files: {} });
  assert.deepEqual(missing.valid, []);
  assert.equal(missing.findings[0].rule, 'CM-APPROVE-001');
});

test('a major change to book.done revokes the golden that shows it and keeps the one that does not', () => {
  const lock = structuredClone(LOCK);
  lock.meta.lineage = [{ lockHash: OLD, version: '2.0.0', class: 'major', changed: ['book.done'] }];
  const shows = live('mk-book-en');
  const other = live('mk-hours-en');
  const approvals = [
    approval('transcripts/book.json', shows, { lockHash: OLD, touched: { content: ['book.done', 'disclosure.ai'] } }),
    approval('transcripts/hours.json', other, { lockHash: OLD, touched: { content: ['disclosure.ai', 'opener.scope'] } }),
  ];
  const files = {
    'transcripts/book.json': { ...shows, g2: clean({ content: ['book.done'] }) },
    'transcripts/hours.json': { ...other, g2: clean({ content: ['opener.scope'] }) },
  };
  const r = checkApprovals({ lock, lockHash: HASH, approvals, files });
  assert.deepEqual(r.valid, ['transcripts/hours.json']);
  assert.equal(r.findings.length, 1);
  assert.equal(r.findings[0].file, 'transcripts/book.json');
  assert.match(r.findings[0].detail, /book\.done/);
});

test('the touched set this run computes counts even when the approval record understates it', () => {
  const lock = structuredClone(LOCK);
  lock.meta.lineage = [{ lockHash: OLD, version: '2.0.0', class: 'major', changed: ['book.done'] }];
  const f = live();
  const a = approval('transcripts/book.json', f, { lockHash: OLD, touched: { content: ['disclosure.ai'] } });
  const r = checkApprovals({ lock, lockHash: HASH, approvals: [a], files: { 'transcripts/book.json': { ...f, g2: clean({ content: ['book.done'] }) } } });
  assert.deepEqual(r.valid, []);
});

test('freshness: unknown lock hash is not fresh; minor changes never revoke', () => {
  const lock = structuredClone(LOCK);
  lock.meta.lineage = [{ lockHash: OLD, version: '2.0.0', class: 'minor', changed: ['book.done'] }];
  assert.equal(approvalFreshness(lock, HASH, HASH, new Set(['book.done'])), null);
  assert.equal(approvalFreshness(lock, HASH, OLD, new Set(['book.done'])), null);
  assert.match(approvalFreshness(lock, HASH, 'c'.repeat(64), new Set()), /neither/);
});

test('coverageOf maps a transcript to the flows and intents it exercises', () => {
  const book = coverageOf(LOCK, parseStrict(readFileSync(join(MK, 'transcripts', 'mk-book-en.json'))));
  assert.ok(book.flows.has('book_induction'));
  assert.ok(book.intents.has('book_induction'));
  const hours = coverageOf(LOCK, parseStrict(readFileSync(join(MK, 'transcripts', 'mk-hours-en.json'))));
  assert.ok(hours.intents.has('ask_hours'));
  assert.ok(!hours.flows.has('book_induction'));
});

const ok = { g0: 0, g1: 0, transcripts: 0, g4: 0, approvals: 0 };
const allIds = { flows: LOCK.flows.map((f) => f.id), intents: LOCK.intents.map((i) => i.id) };

test('status: production-ready only when every gate passes, the lock is frozen, the floor is met and every flow and intent has a golden', () => {
  const full = computeStatus({ exits: ok, g4Ran: true, warnRules: [], metaStatus: 'frozen', floorMet: true, uncovered: { flows: [], intents: [] }, approvalWarns: 0 });
  assert.equal(full.status, 'production-ready');
  const owed = computeStatus({ exits: ok, g4Ran: true, warnRules: [], metaStatus: 'frozen', floorMet: true, uncovered: allIds, approvalWarns: 0 });
  assert.equal(owed.status, 'concept-ready');
  assert.ok(owed.clearances.some((c) => /golden/.test(c)));
  const draft = computeStatus({ exits: ok, g4Ran: true, warnRules: [], metaStatus: 'draft', floorMet: true, uncovered: { flows: [], intents: [] }, approvalWarns: 0 });
  assert.equal(draft.status, 'concept-ready');
  for (const rule of ['CM-LOCK-014', 'CM-LOCK-016', 'CM-LOCK-027']) {
    assert.equal(computeStatus({ exits: ok, g4Ran: true, warnRules: [rule], metaStatus: 'frozen', floorMet: true, uncovered: { flows: [], intents: [] }, approvalWarns: 0 }).status, 'concept-ready');
  }
  const revoked = computeStatus({ exits: ok, g4Ran: true, warnRules: [], metaStatus: 'frozen', floorMet: true, uncovered: { flows: [], intents: [] }, approvalWarns: 1 });
  assert.equal(revoked.status, 'concept-ready');
});

test('status: exit 1, 2 or 6 from any gate, or G4 not run, is blocked', () => {
  for (const key of Object.keys(ok)) for (const code of [1, 2, 6]) {
    const s = computeStatus({ exits: { ...ok, [key]: code }, g4Ran: true, warnRules: [], metaStatus: 'frozen', floorMet: true, uncovered: { flows: [], intents: [] }, approvalWarns: 0 });
    assert.equal(s.status, 'blocked', `${key}=${code}`);
    assert.ok(s.reasons.length > 0);
  }
  assert.equal(computeStatus({ exits: ok, g4Ran: false, warnRules: [], metaStatus: 'frozen', floorMet: false, uncovered: { flows: [], intents: [] }, approvalWarns: 0 }).status, 'blocked');
});

test('S-14: a G4 that exited 6 is one "blocked by" line, not two', () => {
  const s = computeStatus({ exits: { g0: 0, g1: 0, transcripts: 0, g4: 6, approvals: 0 }, g4Ran: false, warnRules: [], metaStatus: 'frozen', floorMet: false, uncovered: { flows: [], intents: [] }, approvalWarns: 0 });
  assert.deepEqual(s.reasons, ['G4 (replay) exited 6']);
  const t = computeStatus({ exits: { g0: 1, g1: 0, transcripts: 0, g4: 0, approvals: 0 }, g4Ran: false, warnRules: [], metaStatus: 'frozen', floorMet: false, uncovered: { flows: [], intents: [] }, approvalWarns: 0 });
  assert.deepEqual(t.reasons, ['G0 (lock) exited 1', 'G4 (replay) did not run']);
});
