// approvals.mjs — approvals of golden transcripts, transcript coverage and the verify status (SPEC 6.2, 18, 19.4).
//
// Pure functions; `scripts/verify.mjs` reads the files and spawns the gates. This module imports no gate.
//
// approvalFreshness(lock, lockHash, approvalLockHash, touchedIds) -> null when fresh, else the reason.
//   Fresh: the approval's lockHash is the current hash, or it sits in meta.lineage and no lineage entry from it
//   onward of class major has a `changed` id in touchedIds (the same reading as G2's transcript freshness).
// checkApprovals({ lock, lockHash, approvals, files }) -> { findings, valid: [file] }
//   `approvals` is the array of transcripts/approvals.json; `files` maps each approved file (bot-relative) to
//   { bytes, transcript, g2: { judged, clean, touched } } as read and judged in this run (absent when missing).
//   CM-APPROVE-001, in this order, one finding per approval at most:
//     ERROR  the file's own `origin` (read from the transcript, never from the record) is not recorded-live, or
//            the record names a path outside transcripts/;
//     WARN   revoked: the file is missing, its sha256 differs from the record (it was edited), its approval is
//            not fresh (a major change touched it, or its lockHash is unknown), or it did not pass G2 and G3 in
//            this run. A revoked approval is not a violation: the golden no longer counts, which caps the status.
//   The touched set is the union of the record's `touched` and the set G2 computed in this run, so an approval
//   record that understates what its transcript shows cannot dodge a revocation.
// coverageOf(lock, transcript) -> { flows: Set, intents: Set } the flows and intents a transcript exercises:
//   a flow when a turn's state is one of its nodes; an intent whose handler is that flow; an intent whose handler
//   names content (content_ref or switch_off.content_ref) the transcript shows; an answer intent when a
//   facts_lookup call asks one of its topics. Informational mapping: the verdict on coverage is CM-REPLAY-010.
// computeStatus({ exits, g4Ran, warnRules, metaStatus, floorMet, uncovered, approvalWarns }) ->
//   { status: blocked | concept-ready | production-ready, reasons: [], clearances: [] }
//   blocked: any of exits.{g0,g1,transcripts,g4,approvals} is 1, 2 or 6, or G4 did not run;
//   production-ready: not blocked, no WARN under CM-LOCK-014/016/027, meta.status frozen, floor met, no revoked
//   approval, and every flow and intent has at least one valid golden; concept-ready otherwise, with the
//   clearances still owed.
import { finding } from './findings.mjs';
import { sha256 } from './canonical.mjs';

const RULE = 'CM-APPROVE-001';
const SUGGEST = 'approve only a recorded-live transcript that passes G2 and G3 under the current lock; an owner re-approves after any edit or major change';

export function approvalFreshness(lock, lockHash, approvalLockHash, touchedIds) {
  if (approvalLockHash === lockHash) return null;
  const k = lock.meta.lineage.findIndex((e) => e.lockHash === approvalLockHash);
  if (k < 0) return `lockHash ${approvalLockHash} is neither the current lock nor in meta.lineage`;
  const hit = lock.meta.lineage.slice(k).find((e) => e.class === 'major' && e.changed.some((id) => touchedIds.has(id)));
  return hit ? `a major change after the approval (version ${hit.version}) changed ${hit.changed.filter((id) => touchedIds.has(id)).join(', ')}` : null;
}

const flat = (touched) => Object.values(touched ?? {}).flat().filter((x) => typeof x === 'string');

export function checkApprovals({ lock, lockHash, approvals, files }) {
  const findings = [];
  const valid = [];
  approvals.forEach((a, i) => {
    const file = typeof a?.file === 'string' ? a.file : '';
    const F = (level, detail) => findings.push(finding({ level, rule: RULE, gate: 'verify', file: file || 'transcripts/approvals.json', pointer: `/approvals/${i}`, detail, suggestion: SUGGEST }));
    if (!/^transcripts\/[^/\\]+\.json$/.test(file) || file === 'transcripts/approvals.json') return F('ERROR', `the approval names "${file}", which is not a transcript file in transcripts/`);
    const got = files[file];
    if (!got || !got.bytes) return F('WARN', 'revoked: the approved transcript is missing');
    const origin = got.transcript?.origin;
    if (origin !== 'recorded-live') return F('ERROR', `the transcript's origin is "${origin}": only a recorded-live transcript can be a golden (a replay or hand-written transcript never can)`);
    if (sha256(got.bytes) !== a.sha256) return F('WARN', 'revoked: the transcript\'s sha256 differs from the approval (it was edited after approval)');
    const ids = new Set([...flat(a.touched), ...flat(got.g2?.touched)]);
    const stale = approvalFreshness(lock, lockHash, a.lockHash, ids);
    if (stale) return F('WARN', `revoked: ${stale}`);
    if (!got.g2?.judged || !got.g2?.clean) return F('WARN', 'revoked: the transcript did not pass G2 and G3 in this run');
    valid.push(file);
  });
  return { findings, valid };
}

export function coverageOf(lock, transcript) {
  const flows = new Set();
  const intents = new Set();
  const content = new Set();
  const topics = new Set();
  const flowIds = new Set(lock.flows.map((f) => f.id));
  for (const t of transcript.turns ?? []) {
    const flow = typeof t.state === 'string' && t.state.includes('/') ? t.state.split('/')[0] : null;
    if (flow && flowIds.has(flow)) flows.add(flow);
    for (const k of t.contentKeys ?? []) content.add(k);
    for (const c of t.toolCalls ?? []) if (c.tool === 'facts_lookup' && typeof c.input?.topic === 'string') topics.add(c.input.topic);
  }
  for (const i of lock.intents) {
    const h = i.handler ?? {};
    if (h.flow && flows.has(h.flow)) intents.add(i.id);
    if (h.content_ref && content.has(h.content_ref)) intents.add(i.id);
    if (h.switch_off?.content_ref && content.has(h.switch_off.content_ref)) intents.add(i.id);
    if (Array.isArray(h.topics) && h.topics.some((x) => topics.has(x))) intents.add(i.id);
  }
  return { flows, intents };
}

const GATE_NAMES = { g0: 'G0 (lock)', g1: 'G1 (derived)', transcripts: 'G2/G3 (recorded transcripts)', g4: 'G4 (replay)', approvals: 'approvals (CM-APPROVE-001)' };
const CLEARANCE_RULES = { 'CM-LOCK-014': 'an inferred entry awaits owner confirmation (CM-LOCK-014)', 'CM-LOCK-016': 'a WARN under CM-LOCK-016', 'CM-LOCK-027': 'a conflict settled by a source rule awaits an owner decision (CM-LOCK-027)' };

export function computeStatus({ exits, g4Ran, warnRules = [], metaStatus, floorMet, uncovered, approvalWarns = 0 }) {
  const reasons = [];
  for (const [k, code] of Object.entries(exits)) if (code === 1 || code === 2 || code === 6) reasons.push(`${GATE_NAMES[k] ?? k} exited ${code}`);
  // One line per cause (S-14): G4 that ran and exited 1, 2 or 6 is already named above.
  if (!g4Ran && !reasons.some((r) => r.startsWith('G4 (replay) exited'))) reasons.push('G4 (replay) did not run');
  if (reasons.length) return { status: 'blocked', reasons, clearances: [] };
  const clearances = [];
  for (const rule of [...new Set(warnRules)].sort()) if (CLEARANCE_RULES[rule]) clearances.push(CLEARANCE_RULES[rule]);
  if (metaStatus !== 'frozen') clearances.push(`the lock is ${metaStatus}, not frozen (the owner interview is pending)`);
  if (!floorMet) clearances.push('the coverage floor is not met');
  if (approvalWarns) clearances.push(`${approvalWarns} approval(s) revoked; an owner must re-approve`);
  if (uncovered.flows.length) clearances.push(`no approved golden transcript for flow(s): ${uncovered.flows.join(', ')}`);
  if (uncovered.intents.length) clearances.push(`no approved golden transcript for intent(s): ${uncovered.intents.join(', ')}`);
  return { status: clearances.length ? 'concept-ready' : 'production-ready', reasons, clearances };
}
