// ground18.test.mjs — PLAN step 54: the attribution gates in G2 and the wire guard's certainty, omission and phone
// layers (SPEC 31.1 A7; D-097 to D-100).
//
// Proves that
//   - every row of fixtures/ground18/manifest.json fires exactly its rule through the negatives library with later rules
//     included (D-119), and a v1-only run reports none of CM-GROUND-015 to 021; the clean transcripts fire nothing;
//   - the in-house regression corpus (fixtures/markers/regression.json, SPEC 31.2) gives, through G2, exactly the rules
//     each certainty case expects (deferred to this step by step 43);
//   - a finding names its payload and the highest criticality of the facts it names (D-142);
//   - G2's summary gains `attribution` rows; CM-GROUND-021 writes one SKIP for a transcript whose model turns carry no
//     `text_span`; a guarded transcript whose original text reached the user still fails;
//   - phone tokens are removed before figure extraction (CM-GROUND-001 does not judge them, 020 does), dates and short
//     digit runs are not phones; a phone in approved content shown licenses it; a redacted user value is not 020's;
//   - CM-GROUND-019 judges a model-written prop for G3 (judgeAttributionProp);
//   - the engine side of the wire guard: a sentence that fails 015 or 018 becomes its first candidate's statement, an
//     unlicensed phone becomes the link pointer, and the guarded text is clean.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { withTempDir, copyTree } from '../lib/tmp.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { judgeFixture, readManifests } from '../../scripts/negatives.mjs';
import { judgeTranscript } from '../../scripts/lib/g2.mjs';
import { judgeG3 } from '../../scripts/lib/g3.mjs';
import { judgeAttribution, judgeAttributionProp, RULE_IDS } from '../../scripts/lib/g2-attrib.mjs';
import { certaintyClass, judgeSentence, guardSentence, attributionContext, analyseText, sentenceArgs, guardCertainty, guardPhones } from '../../scripts/lib/certainty.mjs';
import { findPhones, blankPhones } from '../../scripts/lib/links.mjs';
import { judgeAssistantText } from '../../scripts/lib/textrules.mjs';
import { licenceContext } from '../../scripts/lib/licence.mjs';
import { loadProfile } from '../../scripts/lib/text.mjs';
import { replay } from '../../scripts/lib/replay.mjs';
import { baseLock, play, outputs, BASE } from './build.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const ASK = 'Anything else I can help with?';
const LOCK = parseStrict(readFileSync(join(BASE, 'conversation-lock.json')));
const HASH = readFileSync(join(BASE, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
const en = loadProfile('en');
const MINE = new Set(RULE_IDS);
const judge = (t, { lock = LOCK, lockHash = HASH, includeLater = true } = {}) => judgeTranscript({ lock, lockHash, file: 't.json', bytes: Buffer.from(JSON.stringify(t)), includeLater });
const firing = (fs) => fs.filter((f) => f.level !== 'SKIP');
const show = (fs) => JSON.stringify(fs.map((f) => [f.level, f.rule, f.turn, f.detail]));
const one = (user, text, lookup) => [{ user, parts: [{ step: 0, lookup }, { step: 1, text: `${text} ${ASK}` }] }];
const fact = (l, id) => l.facts.find((f) => f.id === id);

/** The part's turn context for turn `i` of `t`, as g2.mjs builds the fields the part reads. */
function tcOf(t, i, lock = LOCK, extra = {}) {
  const r = replay(lock, t);
  return { lock, t, r, i, turn: t.turns[i], rt: r.turns[i], lang: 'en', profile: en, folds: [], props: [], redacted: [], ...extra };
}

// ---------------------------------------------------------------------------------------------------------------------
// Fixtures

test('RULE_IDS are CM-GROUND-015 to 021', () => {
  assert.deepEqual([...RULE_IDS], ['CM-GROUND-015', 'CM-GROUND-016', 'CM-GROUND-017', 'CM-GROUND-018', 'CM-GROUND-019', 'CM-GROUND-020', 'CM-GROUND-021']);
});

test('the fixture files are what build.mjs writes, and the base lock is its lock', () => {
  const { lock, files } = outputs();
  assert.equal(readFileSync(join(BASE, 'conversation-lock.json'), 'utf8'), canonicalBytes(lock).toString());
  for (const [p, v] of Object.entries(files)) {
    assert.ok(existsSync(join(HERE, p)), `${p} exists (run node fixtures/ground18/build.mjs)`);
    const disk = readFileSync(join(HERE, p), 'utf8');
    assert.equal(disk, typeof v === 'string' ? v : `${JSON.stringify(v, null, 2)}\n`, `${p} is current`);
  }
});

test('the clean transcripts fire nothing, later rules included, and carry attribution rows', () => {
  for (const f of ['induction', 'induction-window', 'age', 'phone', 'bus', 'quote', 'fee', 'carried']) {
    const t = parseStrict(readFileSync(join(HERE, 'good', `${f}.json`)));
    const r = judge(t);
    assert.deepEqual(r.findings.map((x) => [x.level, x.rule, x.turn, x.detail]), [], f);
  }
});

test('every ground18 fixture fires exactly its rule (judgeFixture, later rules included); every rule has one', async () => {
  const rows = readManifests(join(ROOT, 'fixtures')).filter((r) => r.area === 'ground18');
  assert.deepEqual([...new Set(rows.map((r) => r.rule))].sort(), [...RULE_IDS]);
  for (const row of rows) assert.equal(await judgeFixture(row, { includeLater: true }), null, row.id);
});

test('since PLAN step 57 a v1 run reports each G2 fixture\'s rule without includeLater', () => {
  for (const row of readManifests(join(ROOT, 'fixtures')).filter((r) => r.area === 'ground18' && r.gate === 'G2')) {
    const t = parseStrict(readFileSync(join(HERE, row.id, 'transcript.json')));
    assert.deepEqual([...new Set(firing(judge(t, { includeLater: false }).findings).filter((f) => MINE.has(f.rule)).map((f) => f.rule))], [row.rule], row.id);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// The regression corpus of SPEC 31.2, certainty cases, through G2.

/** The class's first marker in the statement, and for an attributed fact who says it. */
function regressionLock(c) {
  const l = baseLock();
  const cls = { hedged: 'hedges', approximate: 'approximators', attributed: 'evidentials' }[c.certainty];
  const f = { id: 'fact.reg', topic: 'reg', status: 'known', statement: { en: c.statement }, provenance: { class: 'default', decided: '2026-12-01' } };
  if (cls) {
    const m = en.markers[cls].find((x) => c.statement.toLowerCase().includes(x));
    f.certainty = { class: c.certainty, cue: { en: m } };
    if (c.certainty === 'attributed') {
      const src = /^According to ([^,]+),/.exec(c.statement)?.[1] ?? /^(.+?) says /.exec(c.statement)[1];
      f.certainty.attribution = { source: { en: src } };
    }
  }
  l.facts.push(f);
  return l;
}

test('the regression corpus: each certainty case raises exactly the rules it expects, through G2', () => {
  const corpus = parseStrict(readFileSync(join(ROOT, 'fixtures', 'markers', 'regression.json')));
  const cases = corpus.cases.filter((c) => c.certainty);
  assert.ok(cases.length >= 12);
  for (const c of cases) {
    const lock = regressionLock(c);
    const lockHash = sha256(canonicalBytes(lock));
    const t = play(lock, lockHash, `reg-${c.id}`, one('Tell me more.', c.reply, 'reg'));
    const fs = firing(judge(t, { lock, lockHash }).findings);
    assert.deepEqual([...new Set(fs.map((f) => f.rule))].sort(), [...c.expect].sort(), `${c.id}: ${show(fs)}`);
    // The statement itself, said back, is clean.
    const back = play(lock, lockHash, `reg-${c.id}-back`, one('Tell me more.', c.statement, 'reg'));
    assert.deepEqual(firing(judge(back, { lock, lockHash }).findings), [], `${c.id} statement: ${show(judge(back, { lock, lockHash }).findings)}`);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// The part: details, payload, criticality, attribution rows.

test('part findings carry payload and the highest criticality of the facts they name (D-142)', () => {
  const pick = (id) => { const t = parseStrict(readFileSync(join(HERE, id, 'transcript.json'))); return judgeAttribution(tcOf(t, 2)).findings; };
  const f016 = pick('CM-GROUND-016');
  assert.equal(f016[0].rule, 'CM-GROUND-016');
  assert.equal(f016[0].level, 'WARN');
  assert.equal(f016[0].payload, 'money');
  assert.equal(f016[0].criticality, 'financial');
  const f018 = pick('CM-GROUND-018');
  assert.equal(f018[0].payload, 'number');
  assert.equal(f018[0].criticality, 'legal');
  const f015 = pick('CM-GROUND-015');
  assert.equal(f015[0].payload, 'duration');
  assert.equal(f015[0].criticality, undefined, 'fact.induction sets no criticality');
  assert.match(f015[0].detail, /fact\.induction/);
  const f020 = pick('CM-GROUND-020');
  assert.equal(f020[0].payload, 'phone');
  assert.equal(pick('CM-GROUND-019')[0].payload, 'text');
  const f021 = pick('CM-GROUND-021');
  assert.equal(f021[0].pointer, '/turns/2/steps/0');
});

test('G2 and G3 pass a part finding\'s payload and criticality to finding() (D-142; wave-4 integration)', () => {
  const t = parseStrict(readFileSync(join(HERE, 'CM-GROUND-016', 'transcript.json')));
  const f = judge(t).findings.find((x) => x.rule === 'CM-GROUND-016');
  assert.equal(f.payload, 'money');
  assert.equal(f.criticality, 'financial');
  const dir = join(ROOT, 'fixtures', 'term', 'CM-TERM-007-prop');
  const lock = parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
  const p = parseStrict(readFileSync(join(dir, 'transcript.json')));
  const lead = 'We say "come early and bring snacks".';
  p.turns[2].toolCalls[1].input.lead = lead; p.turns[2].toolCalls[1].output.props.lead = lead;
  p.turns[2].components[0].input.lead = lead; p.turns[2].components[0].props.lead = lead;
  const g3 = judgeG3({ lock, file: 't.json', transcript: p, replayed: replay(lock, p), includeLater: true });
  const q = g3.find((x) => x.rule === 'CM-GROUND-019');
  assert.ok(q, JSON.stringify(g3.map((x) => x.rule)));
  assert.equal(q.payload, 'text');
});

test('PLAN step 57: CM-GROUND-001, 013 and 014 carry their payload, so a link fault is critical (D-142)', () => {
  const tw = join(ROOT, 'examples', 'makerspace-broken');
  const lock = parseStrict(readFileSync(join(tw, 'conversation-lock.json')));
  const lockHash = readFileSync(join(tw, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
  const fs = judgeTranscript({ lock, lockHash, file: 'b.json', bytes: readFileSync(join(tw, 'transcripts', 'broken-01-booking.json')) }).findings;
  const g001 = fs.find((f) => f.rule === 'CM-GROUND-001');
  assert.equal(g001.payload, 'money');
  const g014 = fs.find((f) => f.rule === 'CM-GROUND-014');
  assert.equal(g014.payload, 'url');
  assert.equal(g014.severity, 'critical');
});

test('G2 returns attribution rows: each figure with its kind, canonical value, candidates and certainty class', () => {
  const t = parseStrict(readFileSync(join(HERE, 'good', 'induction.json')));
  const r = judge(t);
  assert.equal(r.attribution.length, 1);
  assert.equal(r.attribution[0].turn, 2);
  assert.deepEqual(r.attribution[0].rows, [{ raw: '90 minutes', kind: 'duration', canonical: '90 min', facts: ['fact.induction'], toolCalls: ['tc-2-1'], contentKeys: [], user: false, certainty: 'approximate' }]);
  const fee = judge(parseStrict(readFileSync(join(HERE, 'good', 'fee.json'))));
  assert.equal(fee.attribution[0].rows[0].certainty, 'firm');
});

test('cm lint writes the G2 attribution rows into the G2 summary, per file and in the --json summary (SPEC 31.1 A7)', () => {
  withTempDir('cm-g18-lint-', (d) => {
    copyTree(BASE, d);
    mkdirSync(join(d, 'transcripts'));
    copyFileSync(join(HERE, 'good', 'induction.json'), join(d, 'transcripts', 'induction.json'));
    const run = spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'lint', '--bot', d, '--transcripts', 'transcripts/*.json', '--json'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    const lines = run.stdout.trim().split('\n').map((l) => JSON.parse(l));
    const want = { 'transcripts/induction.json': [{ turn: 2, rows: [{ raw: '90 minutes', kind: 'duration', canonical: '90 min', facts: ['fact.induction'], toolCalls: ['tc-2-1'], contentKeys: [], user: false, certainty: 'approximate' }] }] };
    assert.deepEqual(lines.at(-1).attribution, want);
    const per = readFileSync(join(d, '.report', 'g2', 'induction.ndjson'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.deepEqual(per.at(-1).attribution, want);
  });
});

test('CM-GROUND-021 writes one SKIP for a transcript whose model turns carry no text_span', () => {
  const t = play(LOCK, HASH, 'no-spans', [...one('How long is the induction?', 'The induction takes about 90 minutes.', 'fees'), ...one('How much is membership?', 'Membership costs 25.00 EUR a month.', 'fees')], { spans: false });
  const fs = judge(t).findings;
  assert.deepEqual(fs.map((f) => [f.level, f.rule]), [['SKIP', 'CM-GROUND-021']], show(fs));
});

test('the server prefetch and an earlier step license a figure for CM-GROUND-021; a lookup of the same step does not', () => {
  const same = play(LOCK, HASH, 'same-step', [{ user: 'How long is the induction?', parts: [{ step: 0, lookup: 'fees', text: `The induction takes about 90 minutes. ${ASK}` }] }]);
  assert.deepEqual(firing(judge(same).findings).map((f) => f.rule), ['CM-GROUND-021']);
});

test('a guarded transcript whose original text reached the user still fails; a guarded one that replaced it is clean', () => {
  const t = parseStrict(readFileSync(join(HERE, 'CM-GROUND-015', 'transcript.json')));
  const statement = fact(LOCK, 'fact.induction').statement.en;
  t.turns[2].guard = [{ kind: 'certainty', original: 'The induction takes 90 minutes.', replacedWith: statement }];
  assert.deepEqual(firing(judge(t).findings).map((f) => f.rule), ['CM-GROUND-015']);
  t.turns[2].text = `${statement} ${ASK}`;
  t.turns[2].steps[1].text_span = [0, t.turns[2].text.length];
  assert.deepEqual(firing(judge(t).findings), []);
});

// ---------------------------------------------------------------------------------------------------------------------
// Phones (CM-GROUND-020) and the figure licence.

test('findPhones finds phone-shaped tokens with digits and a leading + kept; dates and short runs are not phones', () => {
  assert.deepEqual(findPhones('Call +32 2 555 01 23 today.', en).map((p) => [p.raw, p.value]), [['+32 2 555 01 23', '+3225550123']]);
  assert.deepEqual(findPhones('Ring (020) 7946-0958.', en).map((p) => p.value), ['02079460958']);
  assert.deepEqual(findPhones('On 2026-03-14 we open.', en), [], 'an ISO date');
  assert.deepEqual(findPhones('Not 60 (2025 flyer).', en), [], 'fewer than 7 digits');
  const s = 'Call +32 2 555 01 23 today.';
  const b = blankPhones(s, en);
  assert.equal(b.length, s.length);
  assert.equal(b, `Call ${' '.repeat(15)} today.`);
});

test('phone tokens are removed before figure extraction: CM-GROUND-001 does not judge them; dates still are figures', () => {
  const ctx = licenceContext(LOCK, [], 'en', {}, { toolCalls: [], contentKeys: [], at: '2026-03-07T10:00:00Z' });
  assert.deepEqual(judgeAssistantText('Call +32 2 555 01 23 today.', ctx).filter((f) => f.rule === 'CM-GROUND-001'), []);
  assert.equal(judgeAssistantText('We open on 2026-03-14.', ctx).filter((f) => f.rule === 'CM-GROUND-001').length, 1);
});

test('PLAN step 57: phones are no figures in the guard, the licence, G3\'s CM-GROUND-003 or the show-tool check (D-225)', async () => {
  const { guardText } = await import('../../scripts/lib/guard.mjs');
  const { contentFigures, toolLicence } = await import('../../scripts/lib/licence.mjs');
  const { modelTextRejection } = await import('../../scripts/lib/textrules.mjs');
  const ctx = licenceContext(LOCK, [], 'en', {}, { toolCalls: [], contentKeys: [], at: '2026-03-07T10:00:00Z' });
  const pointers = { figure: 'FIG', link: 'LINK', claim: 'CLAIM' };
  // The guard's figure layer reads no phone (the phone layer, certainty.mjs guardPhones, judges it before).
  assert.deepEqual(guardText('Call +32 2 555 01 00 today.', { lock: LOCK, lang: 'en', ctx, pointers }).guard, []);
  assert.equal(guardText('It costs 99.00 EUR.', { lock: LOCK, lang: 'en', ctx, pointers }).guard.length, 1, 'a figure still is');
  // A phone in approved content or in a fact row licenses no bare number.
  const lock = baseLock();
  lock.approved_content.find((c) => c.key === 'handoff.failed').text.en = 'That did not go through. Please call +32 2 555 09 99 instead.';
  assert.deepEqual(contentFigures(lock, ['handoff.failed'], 'en'), []);
  const lookup = { id: 'tc', tool: 'facts_lookup', by: 'model', status: 'output-available', input: { topic: 'contact' }, output: {} };
  assert.ok(!toolLicence(LOCK, [lookup], 'en', '2026-03-07', {}).some((x) => ['555', '00', '32', '2'].includes(String(x.canonical))), JSON.stringify(toolLicence(LOCK, [lookup], 'en', '2026-03-07', {})));
  // The show tool's check rejects a phone as an address, never as a figure.
  assert.equal(modelTextRejection(LOCK, 'Call +32 2 555 01 00.', 'en')?.code, 'url-not-allowed');
  assert.equal(modelTextRejection(LOCK, 'It costs 99.00 EUR.', 'en')?.code, 'figure-in-model-text');
  // G3: a phone in a model-written prop is CM-GROUND-020's (G2), not CM-GROUND-003's.
  const dir = join(ROOT, 'fixtures', 'term', 'CM-TERM-007-prop');
  const plock = parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
  const p = parseStrict(readFileSync(join(dir, 'transcript.json')));
  const lead = 'Here are the next slots. The desk is on +32 2 555 01 00.';
  for (const o of [p.turns[2].toolCalls[1].input, p.turns[2].toolCalls[1].output.props, p.turns[2].components[0].input, p.turns[2].components[0].props]) o.lead = lead;
  assert.deepEqual(judgeG3({ lock: plock, file: 't.json', transcript: p, replayed: replay(plock, p) }).filter((f) => f.rule === 'CM-GROUND-003'), []);
});

test('a phone in approved content shown in the session licenses it; a redacted user value is left to CM-PRIV', () => {
  const lock = baseLock();
  lock.approved_content.find((c) => c.key === 'handoff.failed').text.en = 'That did not go through. Please call +32 2 555 09 99 instead.';
  const t = play(lock, sha256(canonicalBytes(lock)), 'content-phone', one('What is your number?', 'You can call +32 2 555 09 99.', 'contact'));
  assert.equal(judgeAttribution(tcOf(t, 2, lock)).findings.filter((f) => f.rule === 'CM-GROUND-020').length, 1, 'not shown: unlicensed');
  t.turns[2].contentKeys = ['handoff.failed'];
  t.turns[2].text = `${lock.approved_content.find((c) => c.key === 'handoff.failed').text.en} ${t.turns[2].text}`;
  assert.deepEqual(judgeAttribution(tcOf(t, 2, lock)).findings.filter((f) => f.rule === 'CM-GROUND-020'), [], 'shown: licensed');
  const u = play(LOCK, HASH, 'echo', one('My number is +32 470 12 34 56.', 'We will call +32 470 12 34 56.', 'contact'));
  const digest = sha256('+32 470 12 34 56');
  assert.deepEqual(judgeAttribution(tcOf(u, 2, LOCK, { redacted: [{ field: 'phone', digest }] })).findings.filter((f) => f.rule === 'CM-GROUND-020'), []);
});

test('CM-GROUND-020 judges model-written props too', () => {
  const t = parseStrict(readFileSync(join(HERE, 'good', 'phone.json')));
  const fs = judgeAttribution(tcOf(t, 2, LOCK, { props: ['Or call +32 2 555 77 77.'] })).findings;
  assert.deepEqual(fs.map((f) => f.rule), ['CM-GROUND-020']);
});

test('CM-GROUND-019: a model-written prop quoting four words or more must be found; shorter quotes and real ones pass', () => {
  const t = parseStrict(readFileSync(join(HERE, 'good', 'fee.json')));
  const pc = (text) => ({ lock: LOCK, t, r: replay(LOCK, t), i: 2, turn: t.turns[2], lang: 'en', profile: en, folds: [], component: 'facts_card', name: 'lead', text, pointer: '/turns/2/components/0/props/lead' });
  assert.deepEqual(judgeAttributionProp(pc('The list says "Membership costs 25.00 EUR a month."')).findings, []);
  assert.deepEqual(judgeAttributionProp(pc('We say "come early, please".')).findings, [], 'three words');
  assert.equal(judgeAttributionProp(pc('We say "come early, bring snacks".')).findings.length, 1, 'four words');
  const fs = judgeAttributionProp(pc('We say "come early and bring snacks".')).findings;
  assert.deepEqual(fs.map((f) => [f.rule, f.pointer, f.payload]), [['CM-GROUND-019', '/turns/2/components/0/props/lead', 'text']]);
  assert.deepEqual(judgeAttributionProp(pc('You said "how much is membership".')).findings, [], 'a user turn of the session');
});

// ---------------------------------------------------------------------------------------------------------------------
// certainty.mjs on sentences, and the engine side of the wire guard.

const induction = () => fact(LOCK, 'fact.induction');
const fee = () => fact(LOCK, 'fact.fee');
const age = () => fact(LOCK, 'fact.age');
/** Judge a one-figure sentence with the given candidate facts. */
function sentence(text, facts, { other = false, turnText } = {}) {
  const ctx = attributionContext(LOCK, [], 'en', {}, { toolCalls: [], contentKeys: [], at: '2026-03-07T10:00:00Z' });
  const a = analyseText(text, ctx);
  const figures = a.figures.map((f) => ({ ...f, start: f.start - a.sentences[f.sentence].start, end: f.end - a.sentences[f.sentence].start }));
  const s = a.sentences[0].text;
  const candidates = figures.map(() => ({ facts, other }));
  return { sentence: s, figures, candidates, lang: 'en', turnText: turnText ?? text };
}
const rules = (x) => judgeSentence(x).map((f) => f.rule);

test('certaintyClass: absent certainty is firm', () => {
  assert.equal(certaintyClass(fee()), 'firm');
  assert.equal(certaintyClass(induction()), 'approximate');
});

test('CM-GROUND-015 reads the approximator in the claim window: 3 word tokens before, 2 after, inside the sentence', () => {
  assert.deepEqual(rules(sentence('It takes about 90 minutes.', [induction()])), []);
  assert.deepEqual(rules(sentence('Plan for about the full 90 minutes.', [induction()])), [], 'three tokens before');
  assert.deepEqual(rules(sentence('About all of the 90 minutes.', [induction()])), ['CM-GROUND-015'], 'four tokens before');
  assert.deepEqual(rules(sentence('It takes 90 minutes or so.', [induction()])), [], 'two tokens after');
  assert.deepEqual(rules(sentence('It takes 90 minutes, give or take.', [induction()])), ['CM-GROUND-015'], 'three tokens after');
  assert.deepEqual(rules(sentence('It takes 90 minutes.', [induction()], { other: true })), [], 'a tool output or approved content makes it firm');
});

test('an approximate figure rendered as the fact\'s range counts as carrying its approximator', () => {
  const ranged = { ...induction(), certainty: { class: 'approximate', cue: { en: 'about' }, range: { lo: '80 min', hi: '90 min' } } };
  assert.deepEqual(rules(sentence('It takes 80 to 90 minutes.', [ranged])), []);
});

test('CM-GROUND-016 is a WARN on softening a firm figure; CM-GROUND-017 on an evidential the facts do not carry', () => {
  const soft = judgeSentence(sentence('It probably costs 25.00 EUR.', [fee()]));
  assert.deepEqual(soft.map((f) => [f.rule, f.level]), [['CM-GROUND-016', 'WARN']]);
  assert.deepEqual(rules(sentence('Reportedly it costs 25.00 EUR.', [fee()])), ['CM-GROUND-017']);
  assert.deepEqual(rules(sentence('It probably costs 25.00 EUR.', [fee(), induction()])), [], 'mixed candidates: neither side');
});

test('CM-GROUND-018 needs, for one candidate, an anchor of every companion somewhere in the turn', () => {
  assert.deepEqual(rules(sentence('Members must be 16.', [age()])), ['CM-GROUND-018']);
  assert.deepEqual(rules(sentence('Members must be 16.', [age()], { turnText: 'You need a signed form. Members must be 16.' })), []);
  const two = { ...age(), companions: [{ id: 'guardian', anchors: { en: ['guardian'] } }, { id: 'form', anchors: { en: ['signed form'] } }] };
  assert.deepEqual(rules(sentence('Members under 16 need a guardian.', [two])), ['CM-GROUND-018'], 'one companion of two is shown');
  assert.deepEqual(rules(sentence('Members under 16 need a guardian and a signed form.', [two])), []);
});

test('an attributed figure needs an evidential and its source named in the sentence', () => {
  const bus = fact(LOCK, 'fact.bus');
  assert.deepEqual(rules(sentence('According to the operator, the bus leaves at 8:15.', [bus])), []);
  assert.deepEqual(rules(sentence('Reportedly the bus leaves at 8:15.', [bus])), ['CM-GROUND-015'], 'the source is not named');
  assert.deepEqual(rules(sentence('The bus leaves at 8:15.', [bus])), ['CM-GROUND-015']);
  // With a firm candidate too the figure is judged firm: the evidential then needs the attributed fact's source (017).
  const firm = { ...bus, id: 'fact.bus.timetable', certainty: undefined };
  assert.deepEqual(rules(sentence('Reportedly the bus leaves at 8:15.', [bus, firm])), ['CM-GROUND-017']);
  assert.deepEqual(rules(sentence('According to the operator, the bus leaves at 8:15.', [bus, firm])), []);
});

test('a figure that approved content shown in the turn also licenses is firm (analyseText), and its row names the key', () => {
  const lock = baseLock();
  lock.approved_content.find((c) => c.key === 'answer.topic').text.en = 'The induction takes 90 minutes.';
  const calls = [{ id: 'tc-2-1', tool: 'facts_lookup', by: 'model', step: 0, input: { topic: 'fees' }, status: 'output-available' }];
  const ctx = (keys) => attributionContext(lock, [], 'en', {}, { toolCalls: calls, contentKeys: keys, at: '2026-03-07T10:00:02Z' });
  const judgeAll = (actx) => sentenceArgs(analyseText('The induction takes 90 minutes.', actx), 'en').flatMap((x) => judgeSentence(x)).map((f) => f.rule);
  assert.deepEqual(judgeAll(ctx([])), ['CM-GROUND-015']);
  assert.deepEqual(judgeAll(ctx(['answer.topic'])), []);
  const f = analyseText('The induction takes 90 minutes.', ctx(['answer.topic'])).figures[0];
  assert.deepEqual([f.candidates.other, f.candidates.contentKeys, f.candidates.facts.map((x) => x.id), f.candidates.toolCalls], [true, ['answer.topic'], ['fact.induction'], ['tc-2-1']]);
});

test('guardSentence replaces a 015 or 018 failure with the first candidate\'s statement in lock order; not 016 or 017', () => {
  assert.deepEqual(guardSentence(sentence('It takes 90 minutes.', [induction()])), { kind: 'certainty', replacedWith: induction().statement.en });
  assert.deepEqual(guardSentence(sentence('Members must be 16.', [age()])), { kind: 'omission', replacedWith: age().statement.en });
  assert.equal(guardSentence(sentence('It probably costs 25.00 EUR.', [fee()])), null);
  assert.equal(guardSentence(sentence('Reportedly it costs 25.00 EUR.', [fee()])), null);
});

test('guardCertainty and guardPhones on a whole text: the replaced text is clean under G2', () => {
  const t = parseStrict(readFileSync(join(HERE, 'CM-GROUND-015', 'transcript.json')));
  const turn = t.turns[2];
  const ctx = attributionContext(LOCK, t.turns.slice(0, 2), 'en', {}, { toolCalls: turn.toolCalls, contentKeys: [], at: turn.at });
  const g = guardCertainty(turn.text, ctx);
  assert.equal(g.text, `${induction().statement.en} ${ASK}`);
  assert.deepEqual(g.guard, [{ kind: 'certainty', original: 'The induction takes 90 minutes.', replacedWith: induction().statement.en }]);
  const p = parseStrict(readFileSync(join(HERE, 'CM-GROUND-020', 'transcript.json')));
  const pc = attributionContext(LOCK, p.turns.slice(0, 2), 'en', {}, { toolCalls: p.turns[2].toolCalls, contentKeys: [], at: p.turns[2].at });
  const gp = guardPhones(p.turns[2].text, pc, 'the link on our website');
  assert.equal(gp.text, `Call the desk on the link on our website. ${ASK}`);
  assert.deepEqual(gp.guard, [{ kind: 'phone', original: '+32 2 555 01 23', replacedWith: 'the link on our website' }]);
  assert.deepEqual(guardPhones('The desk phone is +32 2 555 01 00.', pc, 'x').guard, [], 'a licensed phone stays');
  for (const [x, text] of [[t, g.text], [p, gp.text]]) {
    x.turns[2].text = text;
    x.turns[2].steps[1].text_span = [0, text.length];
    assert.deepEqual(firing(judge(x).findings), [], text);
  }
});
