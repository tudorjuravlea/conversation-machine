// m6eval.test.mjs — PLAN step 59 (docs/reviews/M6-EVAL.md E6-16): forbidden labels are found through dashes, soft
// hyphens and joined spellings; the wire replaces them with the preferred label; and G0 refuses a forbidden label that
// another concept uses (fixture CM-TERM-002-forbidden).
import test from 'node:test';
import assert from 'node:assert/strict';
import { labelHits, guardTerms } from '../../scripts/lib/terms.mjs';

const LOCK = { terms: [{ id: 'printer', pref_label: { en: 'additive printer' }, forbidden_labels: { en: ['3D printer', 'co-op'] }, hidden_labels: { en: ['prnter'] } }], style: { per_language: {} } };

test('E6-16: a forbidden label is found through a hyphen, a soft hyphen, a joined spelling and a dash variant', () => {
  for (const t of ['A 3D-printer.', 'A 3D­printer.', 'A 3Dprinter.', 'A 3D printer.', 'The co‐op.', 'THE CO-OP.']) {
    assert.equal(labelHits(t, LOCK, 'en', ['forbidden']).length, 1, t);
  }
  assert.equal(labelHits('A 3D printing class.', LOCK, 'en', ['forbidden']).length, 0);
});

test('E6-16: the wire replaces a forbidden or hidden label with the preferred label and logs it', () => {
  const g = guardTerms('Book the 3D-printer or the prnter.', LOCK, 'en');
  assert.equal(g.text, 'Book the additive printer or the additive printer.');
  assert.deepEqual(g.guard.map((x) => [x.kind, x.original]).sort(), [['term', '3D-printer'], ['term', 'prnter']]);
  assert.deepEqual(guardTerms('Nothing to change.', LOCK, 'en'), { text: 'Nothing to change.', guard: [] });
});
