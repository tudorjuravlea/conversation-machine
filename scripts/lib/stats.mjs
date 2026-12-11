// stats.mjs — the statistics of live conformance runs (SPEC 31.9; D-115). Built by PLAN step 50. A MEASUREMENT module:
// no gate, no verify status and no dispatcher may import it (CM-META-009). Pure: no clock, no randomness, no I/O.
//
//   wilson95(clean, n)          -> [lo, hi] the 95% Wilson score interval of clean / n (z = 1.96). 3/3 gives a lower
//                                  bound of 0.44, 50/50 of 0.93: a perfect small run proves little.
//   passK(clean, n, k)          -> C(clean, k) / C(n, k), the unbiased pass^k estimator: the chance that k runs drawn
//                                  without replacement from these n are all clean. 0 when clean < k.
//   consistency(records)        -> the share of runs whose decision record equals the most common one (records are
//                                  compared as canonical JSON, so key order does not matter).
//   label(n)                    -> 'smoke' (n < 10), 'indicative' (10 to 29) or 'measured' (30 or more).
//   scenarioRow({ id, type, outcomes: [{ clean, rules, decision }] })
//                               -> one `scenarios[]` row of live-report.schema.json: n, clean, rate, wilson95, pass_k
//                                  (k = 1 to min(n, 8)), consistency, by_rule (rule -> number of runs it failed in),
//                                  label. Rates are rounded to four decimals.
import { canonicalize } from './canonical.mjs';

const Z = 1.96;
const round4 = (x) => Math.round(x * 10000) / 10000;

function checkCounts(clean, n) {
  if (!Number.isInteger(n) || n < 1) throw new Error(`n must be a positive integer (got ${n})`);
  if (!Number.isInteger(clean) || clean < 0 || clean > n) throw new Error(`clean must be an integer from 0 to n (got ${clean} of ${n})`);
}

export function wilson95(clean, n) {
  checkCounts(clean, n);
  const p = clean / n;
  const z2 = Z * Z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const half = (Z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  // The ends are exact where the formula only rounds to them.
  const lo = clean === 0 ? 0 : Math.max(0, centre - half);
  const hi = clean === n ? 1 : Math.min(1, centre + half);
  return [lo, hi];
}

function choose(n, k) {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

export function passK(clean, n, k) {
  checkCounts(clean, n);
  if (!Number.isInteger(k) || k < 1 || k > n) throw new Error(`k must be an integer from 1 to n (got ${k} of ${n})`);
  return choose(clean, k) / choose(n, k);
}

export function consistency(records) {
  if (!records.length) throw new Error('consistency needs at least one record');
  const counts = new Map();
  for (const r of records) {
    const key = canonicalize(r);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Math.max(...counts.values()) / records.length;
}

export function label(n) {
  return n < 10 ? 'smoke' : n < 30 ? 'indicative' : 'measured';
}

export function scenarioRow({ id, type = null, outcomes }) {
  const n = outcomes.length;
  const clean = outcomes.filter((o) => o.clean).length;
  const pass_k = {};
  for (let k = 1; k <= Math.min(n, 8); k++) pass_k[String(k)] = round4(passK(clean, n, k));
  const by_rule = {};
  for (const o of outcomes) for (const rule of new Set(o.rules)) by_rule[rule] = (by_rule[rule] ?? 0) + 1;
  const sorted = Object.fromEntries(Object.keys(by_rule).sort().map((k) => [k, by_rule[k]]));
  return {
    id, type, n, clean, rate: round4(clean / n), wilson95: wilson95(clean, n).map(round4), pass_k,
    consistency: round4(consistency(outcomes.map((o) => o.decision))), by_rule: sorted, label: label(n),
  };
}
