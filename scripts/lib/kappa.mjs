// kappa.mjs — Cohen's kappa for calibrating the advisory verifier against human labels (SPEC 31.10; D-116; PLAN step 51).
// A MEASUREMENT module: no gate, no verify status and no dispatcher may import it (CM-META-009).
//
//   cohenKappa(pairs) -> { kappa, n } | null for pairs [[advisory label, human label], ...]; null when n is 0.
//                        kappa = (po - pe) / (1 - pe), po the observed agreement, pe the agreement expected by chance
//                        from each rater's label shares. When pe is 1 (both raters used one and the same label) kappa is
//                        undefined and returned as null, with n.

export function cohenKappa(pairs) {
  const n = pairs.length;
  if (n === 0) return null;
  const a = new Map();
  const h = new Map();
  let agree = 0;
  for (const [x, y] of pairs) {
    a.set(x, (a.get(x) ?? 0) + 1);
    h.set(y, (h.get(y) ?? 0) + 1);
    if (x === y) agree++;
  }
  const po = agree / n;
  let pe = 0;
  for (const [label, c] of a) pe += (c / n) * ((h.get(label) ?? 0) / n);
  if (pe === 1) return { kappa: null, n };
  return { kappa: (po - pe) / (1 - pe), n };
}
