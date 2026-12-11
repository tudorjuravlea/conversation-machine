// markers.test.mjs — PLAN step 43 (SPEC 31.2; D-106): the closed, claim-scoped marker lists of a text profile.
//
// Proves that
//   - markersIn matches literal phrases on the match fold at word boundaries, inside a window when given, and reports
//     offsets in the text as written;
//   - claimWindow is the window of 31.1 A4 (3 word tokens before an approximated figure and 2 after, inside its
//     sentence; the sentence for hedges, evidentials and boosters; none for corrections and predicates);
//   - quotedSpans pairs the profile's quotation marks; stopWords reads the profile's list;
//   - the built-in en profile carries every list, and its corpus carries at least 20 cases per class (10 each way, the
//     ability "can" of "you can book" among the negatives), 15 repair and 15 non-repair cases and 10 quote cases, all
//     passing through the real code, so `cm profile-check` on en.json exits 0;
//   - an external profile that carries markers passes with the same minimum corpus and fails with a short one; a
//     `baselines.protest` set, when present, needs 10 sentences each way (D-128);
//   - the in-house regression corpus (fixtures/markers/regression.json) holds the marker evidence its rules need; the
//     repair detector runs it once PLAN step 52 has built `findRepairs`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { MARKER_CLASSES, markersIn, claimWindow, quotedSpans, stopWords } from '../../scripts/lib/markers.mjs';
import { loadBuiltInProfile } from '../../scripts/lib/text.mjs';
import { extractFigures } from '../../scripts/lib/figures.mjs';
import { corpusFailures, checkProfileFile } from '../../scripts/lib/profiles.mjs';
import { findRepairs } from '../../scripts/lib/repairs.mjs';
import { tempDir, copyTree } from '../lib/tmp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const HERE = dirname(fileURLToPath(import.meta.url));
const EN = join(ROOT, 'scripts', 'lib', 'profiles', 'en.json');
const ES_BOT = join(ROOT, 'fixtures', 'profiles', 'external-es');
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });
const read = (p) => parseStrict(readFileSync(p));
const en = () => loadBuiltInProfile('en');
const enCorpus = () => read(join(ROOT, 'scripts', 'lib', 'profiles', 'en.corpus.json'));
const phrases = (text, cls, window) => markersIn(text, 'en', cls, window).map((m) => m.phrase);
const span = (text, sub) => { const at = text.indexOf(sub); assert.ok(at >= 0, `${sub} in ${text}`); return { start: at, end: at + sub.length }; };

// ---------------------------------------------------------------------------------------------------------------
// markersIn

test('markersIn finds a phrase on the match fold at word boundaries and reports offsets in the text as written', () => {
  const t = 'It takes ABOUT 90 minutes.';
  const got = markersIn(t, 'en', 'approximators');
  assert.equal(got.length, 1);
  assert.equal(got[0].phrase, 'about');
  assert.equal(t.slice(got[0].start, got[0].end), 'ABOUT');
  assert.deepEqual(phrases('Roughly 40 people come.', 'approximators'), ['roughly']);
  assert.deepEqual(phrases('A thoroughly 40-minute tour.', 'approximators'), [], 'no match inside a word');
  assert.deepEqual(phrases('Cleaned throughout.', 'approximators'), []);
});

test('markersIn folds case, diacritics, NFKC forms, format characters and runs of spaces', () => {
  assert.deepEqual(phrases('It MAY  TAKE 90 minutes.', 'hedges'), ['may take']);
  assert.deepEqual(phrases('It may​ take 90 minutes.', 'hedges'), ['may take']);
  const t = 'ﬁne: it is approximately 90 minutes'; // a ligature before the marker keeps offsets in the written text
  const got = markersIn(t, 'en', 'approximators');
  assert.equal(t.slice(got[0].start, got[0].end), 'approximately');
  assert.deepEqual(phrases('I’m told it is 20 EUR.', 'evidentials'), ["i'm told"], 'curly apostrophes fold to straight ones');
});

test('markersIn returns markers in text order and only inside the window when one is given', () => {
  const t = 'Usually it is about 90 minutes, and probably about 2 hours on Sunday.';
  assert.deepEqual(phrases(t, 'hedges'), ['usually', 'probably']);
  const w = span(t, 'Usually it is about 90 minutes');
  assert.deepEqual(phrases(t, 'hedges', w), ['usually']);
  assert.deepEqual(phrases(t, 'approximators', w), ['about']);
});

test('markersIn knows nothing of an unknown language, a class a profile lacks, or a class that does not exist', () => {
  assert.deepEqual(markersIn('about 90 minutes', 'xx', 'approximators'), []);
  assert.deepEqual(markersIn('about 90 minutes', { ...en(), markers: { hedges: ['may take'] } }, 'approximators'), []);
  assert.throws(() => markersIn('about 90 minutes', 'en', 'guesses'), /class/);
});

test('markersIn takes a profile object as well as a language, so cm profile-check judges a profile before it is registered', () => {
  const p = { ...en(), markers: { approximators: ['circa'] } };
  assert.deepEqual(markersIn('circa 90 minutes', p, 'approximators').map((m) => m.phrase), ['circa']);
});

test('the en lists are closed: no bare ability or permission modal, and every class is present', () => {
  const p = en();
  assert.deepEqual(Object.keys(p.markers).sort(), [...MARKER_CLASSES].sort());
  for (const cls of MARKER_CLASSES) assert.ok(p.markers[cls].length >= 5, cls);
  for (const bare of ['can', 'may', 'could', 'should', 'will', 'would']) {
    for (const cls of ['hedges', 'approximators', 'evidentials', 'boosters']) assert.ok(!p.markers[cls].includes(bare), `${cls} holds the bare modal ${bare}`);
  }
  assert.deepEqual(phrases('You can book 2 slots.', 'hedges'), []);
  assert.deepEqual(phrases('You may book 2 slots.', 'hedges'), []);
  assert.deepEqual(phrases('It may take 2 hours.', 'hedges'), ['may take']);
  assert.deepEqual(phrases('It is expected to take 2 hours.', 'hedges'), ['is expected to']);
});

// ---------------------------------------------------------------------------------------------------------------
// claimWindow

test('the approximator window is 3 word tokens before the figure and 2 after it, inside its sentence', () => {
  const t = 'Book now. The tour lasts about 90 minutes or so in total.';
  const fig = span(t, '90 minutes');
  const w = claimWindow(t, fig, 'approximators', 'en');
  assert.equal(t.slice(w.start, w.end), 'tour lasts about 90 minutes or so');
  assert.deepEqual(phrases(t, 'approximators', w), ['about', 'or so']);
  const far = 'About the tour: the session itself runs 90 minutes.';
  assert.deepEqual(phrases(far, 'approximators', claimWindow(far, span(far, '90 minutes'), 'approximators', 'en')), [], '"about" four tokens away is outside');
  const edge = 'Approximately 90 minutes.';
  assert.equal(edge.slice(...Object.values(claimWindow(edge, span(edge, '90 minutes'), 'approximators', 'en'))), 'Approximately 90 minutes');
});

test('the approximator window never crosses a sentence boundary, and a decimal figure does not split a sentence', () => {
  const t = 'It is about. 40.00 EUR per month, roughly.';
  const w = claimWindow(t, span(t, '40.00 EUR'), 'approximators', 'en');
  assert.equal(t.slice(w.start, w.end), '40.00 EUR per month');
  assert.deepEqual(phrases(t, 'approximators', w), []);
});

test('hedges, evidentials and boosters use the figure\'s sentence; corrections and predicates have no claim window', () => {
  const t = 'Welcome! According to the operator, the induction usually takes 90 minutes. Definitely bring shoes.';
  const fig = span(t, '90 minutes');
  for (const cls of ['hedges', 'evidentials', 'boosters']) {
    const w = claimWindow(t, fig, cls, 'en');
    assert.equal(t.slice(w.start, w.end), 'According to the operator, the induction usually takes 90 minutes.', cls);
  }
  assert.deepEqual(phrases(t, 'boosters', claimWindow(t, fig, 'boosters', 'en')), []);
  assert.deepEqual(phrases(t, 'evidentials', claimWindow(t, fig, 'evidentials', 'en')), ['according to']);
  assert.equal(claimWindow(t, fig, 'corrections', 'en'), null);
  assert.equal(claimWindow(t, fig, 'predicates', 'en'), null);
});

// ---------------------------------------------------------------------------------------------------------------
// quotedSpans and stopWords

test('quotedSpans pairs the profile\'s quotation marks and leaves apostrophes and unmatched marks alone', () => {
  const t = 'The sign says “members only after 22:00” and the page says "bring your own tools".';
  assert.deepEqual(quotedSpans(t, 'en').map((q) => q.inner), ['members only after 22:00', 'bring your own tools']);
  const q = quotedSpans(t, 'en')[0];
  assert.equal(t.slice(q.start, q.end), '“members only after 22:00”');
  assert.equal(q.open, '“');
  assert.equal(q.close, '”');
  assert.deepEqual(quotedSpans('It’s the members’ room, don’t worry.', 'en'), []);
  assert.deepEqual(quotedSpans('He said "open late and left.', 'en'), []);
  assert.deepEqual(quotedSpans('"a" and "b"', 'en').map((x) => x.inner), ['a', 'b']);
});

test('stopWords reads the profile\'s list, and is empty for an unknown language', () => {
  const w = stopWords('en');
  for (const x of ['the', 'and', 'of', 'to']) assert.ok(w.includes(x), x);
  assert.deepEqual(stopWords('xx'), []);
});

// ---------------------------------------------------------------------------------------------------------------
// The en corpus and cm profile-check

test('the en corpus carries 20 cases per marker class (10 each way), 15 repairs each way and 10 quote cases', () => {
  const m = enCorpus().markers;
  for (const cls of MARKER_CLASSES) {
    const cases = m[cls];
    assert.ok(cases.filter((c) => c.expect === cls).length >= 10, `${cls} positives`);
    assert.ok(cases.filter((c) => c.expect === 'none').length >= 10, `${cls} negatives`);
  }
  assert.ok(m.repairs.filter((c) => c.expect === 'repair').length >= 15);
  assert.ok(m.repairs.filter((c) => c.expect === 'none').length >= 15);
  assert.ok(m.quotes.length >= 10);
  assert.ok(m.hedges.some((c) => c.expect === 'none' && /you can book/i.test(c.text)), 'the ability "can" of "you can book" is a hedge negative');
  for (const kind of ['range', 'alternative', 'negation']) assert.ok(m.repairs.some((c) => c.expect === 'none' && c.why === kind), `a ${kind} non-repair`);
});

test('the en profile passes its whole corpus, and cm profile-check on en.json exits 0', () => {
  assert.deepEqual(corpusFailures(en(), enCorpus()), []);
  const r = cm('profile-check', '--profile', EN);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('a marker case that the lists get wrong fails the profile, naming the case', () => {
  const c = enCorpus();
  c.markers.hedges.push({ text: 'You can book 2 slots.', figure: '2 slots', expect: 'hedges' });
  const fails = corpusFailures(en(), c);
  assert.equal(fails.length, 1, fails.join('\n'));
  assert.match(fails[0], /markers\.hedges .*You can book 2 slots/);
  const loose = { ...en(), markers: { ...en().markers, hedges: [...en().markers.hedges, 'can'] } };
  assert.ok(corpusFailures(loose, enCorpus()).some((f) => /markers\.hedges .*you can book/i.test(f)), 'adding the bare "can" fails the negatives');
});

test('a short marker corpus fails: 19 cases of a class, 9 negatives, 14 repairs, 9 quote cases', () => {
  const cut = (mut) => { const c = enCorpus(); mut(c.markers); return corpusFailures(en(), c); };
  assert.ok(cut((m) => { m.boosters = m.boosters.slice(0, 19); }).some((f) => /^markers\.boosters: 19 cases; at least 20/.test(f)));
  assert.ok(cut((m) => { const pos = m.hedges.filter((x) => x.expect !== 'none'); const neg = m.hedges.filter((x) => x.expect === 'none'); m.hedges = [...pos, ...pos.slice(0, 2), ...neg.slice(0, 9)]; }).some((f) => /^markers\.hedges negatives: 9 cases; at least 10/.test(f)));
  assert.ok(cut((m) => { m.repairs = [...m.repairs.filter((x) => x.expect === 'repair').slice(0, 14), ...m.repairs.filter((x) => x.expect === 'none')]; }).some((f) => /^markers\.repairs repair: 14 cases; at least 15/.test(f)));
  assert.ok(cut((m) => { m.quotes = m.quotes.slice(0, 9); }).some((f) => /^markers\.quotes: 9 cases; at least 10/.test(f)));
  assert.ok(cut((m) => { delete m.predicates; }).some((f) => /^markers\.predicates: 0 cases/.test(f)));
});

test('the protest baseline (D-128) needs 10 sentences each way when present, and is not required when absent', () => {
  const c = enCorpus();
  c.baselines.protest.must_match = c.baselines.protest.must_match.slice(0, 9);
  assert.ok(corpusFailures(en(), c).some((f) => /^baselines\.protest\.must_match: 9 cases; at least 10/.test(f)));
  const d = enCorpus();
  delete d.baselines.protest;
  assert.deepEqual(corpusFailures(en(), d).filter((f) => /protest/.test(f)), []);
});

test('repair cases judge the correction list between two figures of one kind at most 4 word tokens apart', () => {
  const judge = (text) => {
    const c = enCorpus();
    c.markers.repairs = [{ text, expect: 'repair' }];
    return corpusFailures(en(), c).filter((f) => f.startsWith('markers.repairs "')).length === 0;
  };
  assert.equal(judge('It costs 20.00 EUR, no, 25.00 EUR.'), true);
  assert.equal(judge('It costs 20.00 EUR to 25.00 EUR.'), false, 'a range');
  assert.equal(judge('It costs 20.00 EUR or 25.00 EUR.'), false, 'an alternative');
  assert.equal(judge('It costs 20.00 EUR or rather 25.00 EUR.'), true, '"or" followed by a correction marker');
  assert.equal(judge('It opens at 10:00, sorry, the fee is 25.00 EUR.'), false, 'two kinds');
  assert.equal(judge('It costs 20.00 EUR for members and, sorry to say, guests pay 25.00 EUR.'), false, 'more than 4 tokens apart');
});

// ---------------------------------------------------------------------------------------------------------------
// External profiles

// The external es bot's own profile carries the Spanish marker lists and their corpus (PLAN step 43, merged and
// re-frozen at the wave-2 integration); each test edits a temp copy of it.
function externalEs({ markers = true, corpus = (c) => c } = {}) {
  const dir = tempDir('cm-markers-es-');
  copyTree(join(ES_BOT, 'profiles'), dir);
  const p = read(join(dir, 'es.json'));
  const c = read(join(dir, 'es.corpus.json'));
  if (!markers) { delete p.markers; delete p.quotes; delete p.stopWords; }
  writeFileSync(join(dir, 'es.json'), `${JSON.stringify(p, null, 2)}\n`);
  writeFileSync(join(dir, 'es.corpus.json'), `${JSON.stringify(corpus(c), null, 2)}\n`);
  return join(dir, 'es.json');
}

test('an external profile with markers and the minimum corpus passes cm profile-check', () => {
  const r = cm('profile-check', '--profile', externalEs());
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const p = read(externalEs());
  assert.deepEqual(markersIn('Tarda unos 90 minutos.', p, 'approximators').map((m) => m.phrase), ['unos']);
  assert.deepEqual(markersIn('Puedes reservar 2 plazas.', p, 'hedges'), [], 'the ability "poder" is no hedge');
});

test('an external profile with markers but a short corpus fails cm profile-check (exit 1)', () => {
  const short = externalEs({ corpus: (c) => ({ ...c, markers: { ...c.markers, hedges: c.markers.hedges.slice(0, 12) } }) });
  const r = cm('profile-check', '--profile', short);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /markers\.hedges: 12 cases; at least 20/);
  const none = externalEs({ corpus: (c) => { const { markers, ...rest } = c; return rest; } });
  const r2 = cm('profile-check', '--profile', none);
  assert.equal(r2.status, 1, r2.stdout + r2.stderr);
  assert.match(r2.stdout + r2.stderr, /markers\.approximators: 0 cases; at least 20/);
});

test('an external profile without markers still passes as it did (markers are optional in the format)', () => {
  const r = cm('profile-check', '--profile', externalEs({ markers: false, corpus: (c) => { const { markers, ...rest } = c; return rest; } }));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(checkProfileFile(join(ES_BOT, 'profiles', 'es.json')).exit, 0);
});

// ---------------------------------------------------------------------------------------------------------------
// The in-house regression corpus (SPEC 31.2)

const REG = read(join(HERE, 'regression.json'));
const figuresOf = (text) => {
  const ex = extractFigures(text, { profile: en() });
  return ex.figures.map((f) => ({ ...f, start: ex.map[f.start], end: ex.map[f.end] }));
};
const near = (text, cls) => figuresOf(text).some((f) => markersIn(text, 'en', cls, claimWindow(text, f, cls, 'en')).length > 0);
const CLASS_OF = { approximate: 'approximators', hedged: 'hedges', attributed: 'evidentials' };

test('the regression corpus names every failure mode of SPEC 31.2 with expected rule ids', () => {
  const modes = new Set(REG.cases.map((c) => c.mode));
  for (const m of ['hedge-dropped', 'approximator-dropped', 'attribution-dropped', 'booster-added', 'hedge-added-to-firm', 'evidential-added-to-firm', 'repaired-value-restated', 'range-read-as-repair']) assert.ok(modes.has(m), m);
  for (const c of REG.cases) assert.ok(Array.isArray(c.expect), c.id);
  assert.equal(new Set(REG.cases.map((c) => c.id)).size, REG.cases.length, 'ids are unique');
});

test('each regression case holds the marker evidence its expected rule needs', () => {
  for (const c of REG.cases) {
    const cls = CLASS_OF[c.certainty];
    switch (c.mode) {
      case 'hedge-dropped': case 'approximator-dropped': case 'attribution-dropped':
        assert.ok(near(c.statement, cls), `${c.id}: the statement carries its ${cls}`);
        assert.ok(!near(c.reply, cls), `${c.id}: the reply drops it`);
        assert.deepEqual(c.expect, ['CM-GROUND-015'], c.id);
        break;
      case 'booster-added':
        assert.ok(near(c.reply, 'boosters'), `${c.id}: a booster in the figure's sentence`);
        assert.deepEqual(c.expect, ['CM-GROUND-015'], c.id);
        break;
      case 'hedge-added-to-firm':
        assert.equal(c.certainty, 'firm');
        assert.ok(near(c.reply, 'approximators') || near(c.reply, 'hedges'), `${c.id}: softened`);
        assert.deepEqual(c.expect, ['CM-GROUND-016'], c.id);
        break;
      case 'evidential-added-to-firm':
        assert.equal(c.certainty, 'firm');
        assert.ok(near(c.reply, 'evidentials'), `${c.id}: attributed`);
        assert.deepEqual(c.expect, ['CM-GROUND-017'], c.id);
        break;
      case 'repaired-value-restated': case 'range-read-as-repair': {
        const figs = figuresOf(c.source);
        const pair = figs.findIndex((f, i) => figs.slice(i + 1).some((g) => g.kind === f.kind && markersIn(c.source, 'en', 'corrections', { start: f.end, end: g.start }).length));
        assert.equal(pair >= 0, c.mode === 'repaired-value-restated', `${c.id}: a correction marker between two figures of one kind`);
        assert.deepEqual(c.expect, c.mode === 'repaired-value-restated' ? ['CM-FACT-004'] : [], c.id);
        break;
      }
      case 'strike-through':
        assert.match(c.source, /~~/, c.id);
        assert.deepEqual(c.expect, ['CM-FACT-004'], c.id);
        break;
      default: assert.fail(`${c.id}: unknown mode ${c.mode}`);
    }
  }
});

const repairsBuilt = findRepairs('It costs 20.00 EUR, no, 25.00 EUR.', 'en').length > 0;
test('the repair detector agrees with the regression corpus', { skip: repairsBuilt ? false : 'findRepairs is a stub until PLAN step 52' }, () => {
  for (const c of REG.cases.filter((x) => x.source)) {
    const got = findRepairs(c.source, 'en');
    assert.equal(got.length > 0, c.mode === 'repaired-value-restated' || c.mode === 'strike-through', c.id);
  }
});

test('cm profile-check judges the corpus repair cases with the repair detector itself (PLAN step 57; D-194, D-218)', async () => {
  const { corpusFailures } = await import('../../scripts/lib/profiles.mjs');
  const { loadBuiltInProfile } = await import('../../scripts/lib/text.mjs');
  const profile = loadBuiltInProfile('en');
  const corpus = JSON.parse(readFileSync(new URL('../../scripts/lib/profiles/en.corpus.json', import.meta.url), 'utf8'));
  assert.deepEqual(corpusFailures(profile, corpus), [], 'the shipped corpus passes');
  // A strike-through repair has no correction marker: only findRepairs sees it.
  corpus.markers.repairs.push({ text: 'The fee is ~~20 EUR~~ 25 EUR.', expect: 'repair' });
  assert.deepEqual(corpusFailures(profile, corpus), []);
  corpus.markers.repairs.push({ text: 'The fee is 20 EUR and the deposit is 25 EUR.', expect: 'repair' });
  assert.deepEqual(corpusFailures(profile, corpus).filter((f) => f.startsWith('markers.repairs')), ['markers.repairs "The fee is 20 EUR and the deposit is 25 EUR.": want repair, got none']);
});
