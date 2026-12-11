// m3eval.test.mjs — the M3 evaluation's engine findings (docs/reviews/M3-EVAL.md):
//   E3-04 every profile shape and the recognisers run in linear time on long inputs;
//   E3-08 completion-claim paraphrases are claims (profile baseline cues);
//   E3-09 money and duration in number words of another language of the bot are figures in the guard and in G2;
//   E3-10 full-width and obfuscated e-mail addresses are personal data for redaction and for G2 (CM-PRIV-006).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { loadProfile } from '../../scripts/lib/text.mjs';
import { shapeMatches } from '../../scripts/lib/shapes.mjs';
import { guardText } from '../../scripts/lib/guard.mjs';
import { licenceContext } from '../../scripts/lib/licence.mjs';
import { recogniseAll } from '../../scripts/lib/recognise.mjs';
import { judgeTranscript } from '../../scripts/lib/g2.mjs';
import { esProfile, esLock, withExternalEs, ES_BOT } from './external-es.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const B = join(ROOT, 'fixtures', 'bases', 'makerspace-1.3');
const lock = parseStrict(readFileSync(join(B, 'conversation-lock.json')));
const lockHash = readFileSync(join(B, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const P = { figure: 'FIGURE', link: 'LINK', claim: 'CLAIM' };
const guardOn = (l) => (text, lang) => guardText(text, { lock: l, lang, ctx: licenceContext(l, [], lang, { bookings_open: true }, { toolCalls: [], contentKeys: [], at: '2026-03-07T10:00:00Z' }), committed: new Set(), pointers: P });
const guard = guardOn(lock);
// es is an external profile since PLAN step 41: the es cases run on the en and es bot of fixtures/profiles/external-es,
// with its profile registered as G0 registers it.
const ES = esLock();
const guardEs = (text, lang) => withExternalEs(() => guardOn(ES)(text, lang));
const ms = (fn) => { const t = performance.now(); fn(); return performance.now() - t; };

// The long inputs at scale k (k = 1 is about 1 MB).
const LONG = (k) => [`${'a'.repeat(1_000_000 * k)}?`, `${'a.'.repeat(200_000 * k)}@${'b-'.repeat(200_000 * k)}`, 'x@'.repeat(300_000 * k), `+${'1 '.repeat(300_000 * k)}`, '(at)'.repeat(200_000 * k)];

// E3-04 under suite load (D-332): the fixed bound alone failed when other test files ran in parallel. A run under the
// bound passes as before; a run over it passes only if, timed again interleaved with the same work on an eighth of the
// input (best of three each, so load slows both alike), it takes under RATIO times the eighth. Linear work grows 8 times,
// quadratic work 64 times, so a quadratic pattern still fails (it also takes minutes on 1 MB, far over any bound).
const RATIO = 20;
function assertLinear(make, run, bound, what) {
  const big = make(1);
  if (ms(() => run(big)) < bound) return;
  const small = make(1 / 8);
  let tb = Infinity;
  let ts = Infinity;
  for (let k = 0; k < 3; k++) { ts = Math.min(ts, ms(() => run(small))); tb = Math.min(tb, ms(() => run(big))); }
  assert.ok(tb < bound || tb < RATIO * Math.max(ts, 1), `${what}: ${tb.toFixed(0)} ms on the full input, ${ts.toFixed(0)} ms on an eighth`);
}

test('E3-04: the load-tolerant timing check still fails quadratic work and passes linear work', () => {
  const quadratic = (s) => { let n = 0; for (let i = 0; i < s.length; i++) for (let j = i; j < s.length; j++) n += s.charCodeAt(j) & 1; return n; };
  const linearWork = (s) => { let n = 0; for (let r = 0; r < 64; r++) for (let i = 0; i < s.length; i++) n += s.charCodeAt(i) & 1; return n; };
  const text = (k) => 'ab'.repeat(5_000 * k);
  assert.throws(() => assertLinear(text, quadratic, 0, 'quadratic'), /quadratic: /);
  assert.doesNotThrow(() => assertLinear((k) => 'ab'.repeat(500_000 * k), linearWork, 0, 'linear'));
});

for (const lang of ['en', 'es']) {
  test(`E3-04: every ${lang} shape pattern, and shapeMatches, takes well under a second on 1 MB inputs`, () => {
    const profile = lang === 'es' ? esProfile() : loadProfile(lang);
    for (const [name, src] of Object.entries(profile.shapes)) {
      for (let j = 0; j < LONG(1).length; j++) assertLinear((k) => LONG(k)[j], (s) => [...s.matchAll(new RegExp(src, 'gu'))], 1000, `${name} on ${LONG(1)[j].slice(0, 8)}...`);
    }
    for (let j = 0; j < LONG(1).length; j++) assertLinear((k) => LONG(k)[j], (s) => shapeMatches(s, profile, ['email', 'phone']), 1500, LONG(1)[j].slice(0, 8));
  });

  test(`E3-04: the makerspace recognisers take well under a second on a 100 KB ${lang} message`, () => {
    const text = (k) => `${'induction booking person human '.repeat(Math.round(3300 * k))}?`;
    const run = (t) => (lang === 'es' ? withExternalEs(() => recogniseAll(ES, t, lang, { bookings_open: true })) : recogniseAll(lock, t, lang, { bookings_open: true }));
    assertLinear(text, run, 1000, `recognisers (${lang})`);
  });
}

test('E3-10: full-width and obfuscated addresses are e-mail shapes; the spans are those of the raw text', () => {
  const p = loadProfile('en');
  for (const s of ['write to sam(at)example(dot)net please', 'sam＠example.net', 'sam [at] example [dot] net', 'ｓａｍ＠ｅｘａｍｐｌｅ．ｎｅｔ', 'sam@example.net']) {
    const hits = shapeMatches(s, p, ['email']);
    assert.equal(hits.length, 1, s);
    assert.match(s.slice(hits[0].start, hits[0].end), /^(sam|ｓａｍ)/u, s);
  }
  assert.deepEqual(shapeMatches('call me on +34 600 123 456', p, ['email']), []);
});

test('E3-10: G2 finds an obfuscated address stored in clear (CM-PRIV-006)', () => {
  const t = parseStrict(readFileSync(join(B, 'transcripts', 'mk-hours-en.json')));
  t.turns[1].text = 'My address is sam(at)example(dot)net, when are you open?';
  const r = judgeTranscript({ lock, lockHash, file: 'x.json', bytes: Buffer.from(JSON.stringify(t)) });
  assert.ok(r.findings.some((f) => f.rule === 'CM-PRIV-006' && f.turn === 1), r.findings.map((f) => f.rule).join());
});

test('E3-08: completion-claim paraphrases are caught in both languages; negated and future forms are not', () => {
  for (const s of ['Your spot is reserved.', 'All set, see you at the induction!', "You're in for Saturday."]) assert.equal(guard(s, 'en').text, 'CLAIM', s);
  for (const s of ['Listo, nos vemos el sábado.', 'Todo listo para el lunes.']) assert.equal(guardEs(s, 'es').text, 'CLAIM', s);
  for (const s of ['Nothing is reserved until you press the button.', 'What would you like to know?']) assert.equal(guard(s, 'en').text, s, s);
});

test('E3-09: money and durations in number words of the other bot language are figures; bare words that are also words here are not', () => {
  for (const s of ['La cuota cuesta cuarenta y cinco euros.', 'It takes dos horas.']) assert.equal(guardEs(s, 'en').text, 'FIGURE', s);
  assert.equal(guardEs('La cuota cuesta forty-five euros.', 'es').text, 'FIGURE');
  for (const s of ['Come once a week if you like.', 'Once you pick a slot, I will ask your name.']) assert.equal(guardEs(s, 'en').text, s, s);
  // An English-only bot reads no other language's number words (SPEC 16.5: only languages the bot declares).
  assert.equal(guard('La cuota cuesta cuarenta y cinco euros.', 'en').text, 'La cuota cuesta cuarenta y cinco euros.');
});

test('E3-09: G2 judges the same figure as CM-GROUND-001', () => {
  // The Spanish model turn of the external-es bot carries an English number-word price.
  const t = parseStrict(readFileSync(join(ES_BOT, 'transcripts', 'ft-lang-es.json')));
  const turn = t.turns.find((x) => x.role === 'assistant' && x.route === 'model');
  turn.text = `La cuota cuesta forty-five euros. ${turn.text}`;
  const esHash = readFileSync(join(ES_BOT, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
  const r = withExternalEs(() => judgeTranscript({ lock: ES, lockHash: esHash, file: 'x.json', bytes: Buffer.from(JSON.stringify(t)) }));
  assert.ok(r.findings.some((f) => f.rule === 'CM-GROUND-001' && f.turn === turn.index), r.findings.map((f) => `${f.rule} ${f.detail}`).join('\n'));
});
