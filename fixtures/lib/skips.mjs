// skips.mjs — the SKIP findings an older lock or an older runtime gets since PLAN step 57 flipped the 1.8.0 rules to v1.
//
// A "1.5.0+" rule writes one SKIP on a lock of an older schema, naming the bump (D-092): G0's CM-INTENT-001 to 008,
// CM-LOCK-046, CM-PERSONA-008, CM-FACT-006 and 007, G1's CM-DERIVE-009, G4's CM-REPLAY-014; and CM-GROUND-021 writes one for a transcript
// whose model turns carry no `text_span` (an older runtime, D-227). A SKIP judges nothing and is no firing (as cm
// negatives reads it), so a test that pins "only rule X" on an older fixture leaves these out with `unversioned`.
export const VERSION_SKIPS = new Set([
  'CM-INTENT-001', 'CM-INTENT-002', 'CM-INTENT-003', 'CM-INTENT-004', 'CM-INTENT-005', 'CM-INTENT-006', 'CM-INTENT-007',
  'CM-INTENT-008', 'CM-LOCK-046', 'CM-PERSONA-008', 'CM-FACT-006', 'CM-FACT-007', 'CM-DERIVE-009', 'CM-REPLAY-014',
  'CM-GROUND-021',
]);

/** `findings` without the version SKIPs above. */
export const unversioned = (findings) => findings.filter((f) => !(f.level === 'SKIP' && VERSION_SKIPS.has(f.rule)));

/** A gate result `r` with `findings` (and `g2`, `g3` when present) left without the version SKIPs. */
export function withoutVersionSkips(r) {
  if (!r || typeof r !== 'object') return r;
  const out = { ...r };
  for (const k of ['findings', 'g2', 'g3']) if (Array.isArray(r[k])) out[k] = unversioned(r[k]);
  return out;
}
