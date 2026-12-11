// corpus.test.mjs — PLAN step 3, risk R2 (SPEC 26), moved into the profile corpora at step 13a (SPEC 13.6): the R2
// text-rule cases (30 realistic assistant turns per language) now live in scripts/lib/profiles/<lang>.corpus.json
// and run through scripts/lib/profiles.mjs, the code `cm profile-check` and G0 (CM-LOCK-024) use. Since PLAN step 41
// (D-091) en is the only built-in; the es cases run on the external es profile of fixtures/profiles/external-es.
//
// Every turn is judged by judgeAssistantText(), the text-rule code G2 uses. The test reports two counts:
// expected-ERROR turns caught (must be all of them) and false ERRORs on expected-clean turns (must be zero). A
// corpus with no expected-ERROR turn fails, so the test cannot pass vacuously.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { loadProfile } from '../../scripts/lib/text.mjs';
import { judgeAssistantText } from '../../scripts/lib/textrules.mjs';
import { corpusContext, corpusFailures } from '../../scripts/lib/profiles.mjs';
import { esProfile, esCorpus } from './external-es.mjs';

const corpus = (lang) => (lang === 'es' ? esCorpus() : parseStrict(readFileSync(new URL(`../../scripts/lib/profiles/${lang}.corpus.json`, import.meta.url))));
const profile = (lang) => (lang === 'es' ? esProfile() : loadProfile(lang));

test('the en corpus and the external es corpus have 30 text-rule turns and at least one expected-ERROR turn', () => {
  for (const lang of ['en', 'es']) {
    const turns = corpus(lang).textRules;
    assert.equal(turns.length, 30, lang);
    assert.ok(turns.some((t) => t.expect.length > 0), `${lang}: no expected-ERROR turn`);
  }
});

test('R2: every expected-ERROR turn is caught and no expected-clean turn gets an ERROR', (t) => {
  let caught = 0; let expectedErr = 0; let falseErr = 0; let clean = 0;
  const problems = [];
  for (const lang of ['en', 'es']) {
    const c = corpus(lang);
    const ctx = corpusContext(c, profile(lang));
    for (const turn of c.textRules) {
      const got = [...new Set(judgeAssistantText(turn.text, ctx).map((f) => f.rule))].sort();
      const want = [...turn.expect].sort();
      if (want.length) { expectedErr++; if (want.every((r) => got.includes(r))) caught++; } else { clean++; if (got.length) falseErr++; }
      if (JSON.stringify(got) !== JSON.stringify(want)) problems.push(`${turn.id}: want ${want.join(',') || '-'} got ${got.join(',') || '-'}`);
    }
  }
  t.diagnostic(`expected-ERROR turns caught: ${caught}/${expectedErr}; false ERRORs on clean turns: ${falseErr}/${clean}`);
  assert.equal(caught, expectedErr, problems.join('\n'));
  assert.equal(falseErr, 0, problems.join('\n'));
  assert.deepEqual(problems, []);
});

test('the en corpus and the external es corpus pass whole (figures, detection, shapes, baselines)', () => {
  for (const lang of ['en', 'es']) assert.deepEqual(corpusFailures(profile(lang), corpus(lang)), [], lang);
});
