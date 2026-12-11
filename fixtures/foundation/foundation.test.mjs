// foundation.test.mjs — PLAN step 42: the 1.8.0 foundation (SPEC 31.0, 31.12, 31.13; D-127 to D-133).
//
//   - schemas: every lock of the repository still validates (the known deliberate shape faults aside); a lock with every
//     1.5.0 field validates; a bad enum, a general reason without its decision and a closing off an end node fail
//     CM-LOCK-001; a missing language in a new text field fails CM-LOCK-006; transcript 1.4.0 and scenario 1.1.0 fields
//     validate; the measurement schemas compile;
//   - registry: 187 v1, 8 alias, 35 later since PLAN step 57 (188 v1 since step 62, CM-LOCK-047; 189 since step 63, CM-LOCK-048; 190 since D-320, CM-LOCK-049; 191 since D-324, CM-LOCK-050; 192 since D-327, CM-UI-024; 194 since D-328, CM-LOCK-051 and CM-UI-025; 195 since D-333, CM-REPLAY-017); the 42 rows of 1.8.0 (41 in SPEC A.1, CM-FACT-009 in A.3),
//     each with a harm line; reported();
//   - CLI: every 1.8.0 verb is built (a bare call is a usage error, exit 2) and answers --help;
//   - contract-guard: CM-META-009 fails on a planted import of a measurement module (in g2.mjs, in a gate part, of a
//     module that does not exist yet) and on a verdict-like property in a measurement schema;
//   - hooks: in a temp copy of the engine whose parts return a planted finding first, a gate keeps a later rule's finding only with
//     includeLater, keeps a v1 rule's finding always, and throws on a rule outside the part's RULE_IDS (G0, G1, G2, G3,
//     G4);
//   - negatives: judgeFixture judges a row by its gate in any area; cm negatives counts a later rule's row without
//     judging it;
//   - change classes of SPEC 31.0; the generated-app copy list; the en baseline protest corpus (D-128); .gitignore.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync, symlinkSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tempDir, removeTempDir, withTempDir, copyTree, botTreeCopy } from '../lib/tmp.mjs';
import { validateLock } from '../../scripts/lib/lock-validate.mjs';
import { validateTranscript, validateScenario } from '../../scripts/lib/transcript-validate.mjs';
import { RULES, ruleById, reported } from '../../scripts/lib/rules.mjs';
import { changeClass } from '../../scripts/lib/change-class.mjs';
import { engineModules } from '../../scripts/lib/generate.mjs';
import { corpusFailures } from '../../scripts/lib/recognise.mjs';
import { baselinesFor } from '../../scripts/lib/profiles.mjs';
import { judgeFixture, readManifests } from '../../scripts/negatives.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cm = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8' });
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const MK = read('examples/makerspace/conversation-lock.json');

// ---------------------------------------------------------------------------------------------------------------------
// Schemas

// Lock files a G2 or G3 fixture judges without G0 (their faults are elsewhere), and the G0 fixtures whose planted fault
// is a shape fault. These failed validation before step 42 and still do; no other lock may.
const KNOWN_SHAPE_FAULTS = [
  'fixtures/lock/CM-LOCK-001', 'fixtures/lock/CM-LOCK-006', 'fixtures/lock/CM-LOCK-006-guidance', 'fixtures/lock/CM-LOCK-011', 'fixtures/lock/CM-LOCK-020',
  'fixtures/transcript/CM-HANDOFF-010', 'fixtures/transcript/CM-PRIV-009', 'fixtures/ui/CM-HANDOFF-010',
  'fixtures/lock/CM-LOCK-001-preset-date', // PLAN step 62: a demo preset date that is no calendar date
  'fixtures/lock/CM-LOCK-001-reasons', // PLAN step 67 (D-326): six thumbs-down reasons, one over the limit of five
];

function lockFiles(dir, out = []) {
  for (const e of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    if (['node_modules', '.lock-history', 'app', '.report', '.next'].includes(e.name)) continue;
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) lockFiles(rel, out);
    else if (e.name === 'conversation-lock.json') out.push(dir);
  }
  return out;
}

test('every lock of the examples and fixtures still validates against lock schema 1.7.0 (known shape faults aside)', () => {
  const failing = [...lockFiles('examples'), ...lockFiles('fixtures')].filter((d) => validateLock(read(`${d}/conversation-lock.json`)).length).sort();
  assert.deepEqual(failing, [...KNOWN_SHAPE_FAULTS].sort());
  assert.match(read('conversation-lock.schema.json').title, /schema 1\.7\.0$/); // 1.6.0: PLAN step 61, D-307; 1.7.0: PLAN step 62, D-310
});

/** The makerspace lock with every field lock schema 1.5.0 adds (SPEC 31.0 rows 1 to 20). */
function fullLock() {
  const l = structuredClone(MK);
  const prov = structuredClone(l.facts[0].provenance);
  l.meta.schemaVersion = '1.5.0';
  const f = l.facts.find((x) => x.value);
  Object.assign(f, {
    key: 'induction.length', supersedes: ['fact.old'], source_version: { label: 'flyer 2026', date: '2026-01-01' },
    certainty: { class: 'approximate', cue: { en: 'about' }, attribution: { source: { en: 'the flyer' } }, range: { lo: '60', hi: '90' } },
    companions: [{ id: 'guardian', anchors: { en: ['guardian'] }, fact: l.facts[0].id }], criticality: 'safety',
  });
  f.provenance = { ...f.provenance, bound: [{ source_id: l.sources[0].id, sha256: l.sources[0].sha256 }] };
  l.facts.push({ id: 'fact.old', topic: f.topic, status: 'superseded', statement: { en: 'An older statement.' }, provenance: prov });
  l.facts.push({ id: 'fact.phone', topic: f.topic, status: 'known', statement: { en: 'Call the desk.' }, value: { type: 'phone', canonical: '+3212345678', display: { en: '+32 1234 5678' } }, provenance: prov });
  l.terms.push({
    id: 'induction', pref_label: { en: 'induction' }, alt_labels: { en: ['intro session'] }, hidden_labels: { en: ['inducton'] },
    forbidden_labels: { en: ['course'] }, definition: { en: 'The safety session before using the machines.' }, scope_note: { en: 'Not a class.' },
    broader: [], related: [], homograph_of: [{ term: 'induction', decision_id: 'DEC-001' }], change_notes: [{ date: '2026-12-01', note: 'Added.' }], provenance: prov,
  });
  const ri = l.intents.find((i) => i.recogniser);
  ri.recogniser.terms = [{ term: 'induction', classes: ['pref', 'alt'] }];
  ri.taxonomy = 'membership.fees';
  l.intent_taxonomy = {
    nodes: [{ path: 'dialog', description: 'Dialogue acts.' }, { path: 'dialog.close', description: 'Ending the conversation.' },
      { path: 'oos', description: 'Out of scope.' }, { path: 'oos.other', description: 'Anything else.', reserved: true }],
    oos_corpus: { en: ['What is the weather?'] },
    precedence: [{ winner: ri.id, loser: l.intents[0].id, decision_id: 'DEC-001' }],
    mappings: [{ from: 'old_intent', to: [ri.id], relation: 'exactMatch', date: '2026-12-01', change_note: 'Renamed.', decision_id: 'DEC-001' }],
    provenance: prov,
  };
  const line = l.approved_content.find((c) => c.kind === 'fallback' || c.kind === 'refusal');
  l.closings = [{ id: 'bye', line_ref: line.key, next_step_ref: line.key, link_ref: l.links[0].id, component: l.components[0].id, provenance: prov }];
  l.intents.push({ id: 'dialog.close', kind: 'informational', description: 'The user ends the conversation.', handler: { kind: 'close', closing: 'bye' }, taxonomy: 'dialog.close', provenance: prov });
  const end = l.flows.flatMap((fl) => fl.nodes).find((n) => n.kind === 'end');
  end.closing = 'bye';
  line.shape = { reason: { en: 'a' }, alternative: { en: 'b' }, person: { text: { en: 'c' }, route: 'handoff' }, reason_general: true, decision_id: 'DEC-001' };
  const other = l.approved_content.find((c) => c !== line && c.kind === 'refusal') ?? l.approved_content.find((c) => c !== line && c.kind === 'fallback');
  if (other) other.shape = { reason: { en: 'a' }, alternative: { en: 'b' }, person: { text: { en: 'c' }, route: { channel: l.escalation.channels[0].id } } };
  l.registers = l.registers?.length ? l.registers : [{ id: 'calm', when: 'the user is upset', applies_to: {}, provenance: prov }];
  Object.assign(l.registers[0], { example: { en: 'I hear you. Let us sort this out together.' }, test_type: 'pressure', when_text: { en: 'When the user is upset.' } });
  l.persona.traits[0].behaviour_text = { en: 'Answers plainly.' };
  const ur = l.escalation.triggers.find((t) => t.kind === 'user-request');
  l.escalation.triggers.push({ ...structuredClone(ur), id: 'protest', kind: 'protest', action: 'offer-handoff' });
  return l;
}

test('a lock with every 1.5.0 field validates (shape and language coverage)', () => {
  assert.deepEqual(validateLock(fullLock()), []);
});

test('a bad 1.5.0 enum, a general reason without its decision and a closing off an end node fail CM-LOCK-001', () => {
  const cases = [
    (l) => { l.facts.find((x) => x.certainty).certainty.class = 'maybe'; },
    (l) => { l.facts.find((x) => x.criticality).criticality = 'urgent'; },
    (l) => { l.registers[0].test_type = 'smoke'; },
    (l) => { l.escalation.triggers.find((t) => t.kind === 'protest').kind = 'complaint'; },
    (l) => { delete l.approved_content.find((c) => c.shape?.reason_general).shape.decision_id; },
    (l) => { l.flows[0].nodes.find((n) => n.kind !== 'end').closing = 'bye'; },
    (l) => { l.terms.push({ id: 'bare', provenance: l.facts[0].provenance }); },
  ];
  for (const plant of cases) {
    const l = fullLock();
    plant(l);
    const errs = validateLock(l);
    assert.ok(errs.length && errs.every((e) => e.rule === 'CM-LOCK-001'), `${plant}: ${JSON.stringify(errs.slice(0, 2))}`);
  }
});

test('a missing language in a new text field fails CM-LOCK-006', () => {
  for (const plant of [
    (l) => { l.facts.find((x) => x.companions).companions[0].anchors = {}; },
    (l) => { l.registers[0].example = { de: 'Hallo.' }; },
    (l) => { l.intent_taxonomy.oos_corpus = {}; },
    (l) => { l.approved_content.find((c) => c.shape).shape.person.text = { de: 'x' }; },
  ]) {
    const errs = validateLock((() => { const l = fullLock(); plant(l); return l; })());
    assert.ok(errs.length && errs.every((e) => e.rule === 'CM-LOCK-006'), `${plant}: ${JSON.stringify(errs.slice(0, 2))}`);
  }
});

test('transcript schema 1.4.0 and scenario schema 1.1.0 take their new fields; old files still validate', () => {
  const t = read('examples/makerspace/transcripts/mk-book-en.json');
  assert.deepEqual(validateTranscript(t), []);
  const a = t.turns.find((x) => x.role === 'assistant' && x.steps.length);
  a.closing = 'bye';
  a.steps[0].text_span = [0, 5];
  a.guard = [{ kind: 'certainty', original: 'x', replacedWith: 'y' }, { kind: 'omission', original: 'x', replacedWith: 'y' }, { kind: 'phone', original: 'x', replacedWith: 'y' }];
  assert.deepEqual(validateTranscript(t), []);
  a.guard = [{ kind: 'tone', original: 'x', replacedWith: 'y' }];
  assert.ok(validateTranscript(t).length);
  // 1.4.0 (PLAN step 62, D-310): the preset event; an unknown key on it does not validate.
  t.turns.push({ index: t.turns.length, role: 'event', at: a.at, state: 'free', kind: 'preset', preset: 'after_signup' });
  a.guard = [];
  assert.deepEqual(validateTranscript(t), []);
  t.turns[t.turns.length - 1].date = '2027-01-15';
  assert.ok(validateTranscript(t).length);
  assert.match(read('transcript.schema.json').title, /schema 1\.4\.0$/);
  const dir = join(ROOT, 'examples', 'makerspace', 'scenarios');
  const s = JSON.parse(readFileSync(join(dir, readdirSync(dir).find((f) => f.endsWith('.json'))), 'utf8'));
  assert.deepEqual(validateScenario(s), []);
  assert.deepEqual(validateScenario({ ...s, type: 'pressure', targets: { intent: 'ask_prices', oos: false } }), []);
  assert.ok(validateScenario({ ...s, type: 'smoke' }).length);
  assert.match(read('scenario.schema.json').title, /schema 1\.1\.0$/);
});

test('the text profile schema takes markers, quotes and stopWords; the measurement schemas compile', () => {
  const require = createRequire(import.meta.url);
  const Ajv2020 = require('ajv/dist/2020.js');
  const addFormats = require('ajv-formats');
  const ajv = new Ajv2020({ strict: true, strictTypes: false, strictRequired: false });
  addFormats(ajv);
  const profile = read('scripts/lib/profiles/en.json');
  const v = ajv.compile(read('text-profile.schema.json'));
  assert.ok(v({ ...profile, markers: { hedges: ['may'], approximators: ['about'] }, quotes: [['"', '"']], stopWords: ['the'] }), JSON.stringify(v.errors));
  assert.ok(!v({ ...profile, markers: { guesses: ['maybe'] } }));
  for (const n of ['intent-report', 'term-report', 'analytics', 'corpus-diff', 'live-report', 'advisory', 'observations']) {
    const schema = read(`${n}.schema.json`);
    assert.match(schema.title, /schema 1\.0\.0$/, n);
    ajv.compile(schema);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// Registry

const SPEC = readFileSync(join(ROOT, 'docs', 'SPEC.md'), 'utf8');
// The 1.8.0 rows: the 41 PLAN step 57 moved into A.1 ("Added in 1.8.0") and the one left in A.3's second table.
const A1_NEW = (() => {
  const part = SPEC.slice(SPEC.indexOf('### A.1 v1 rules'), SPEC.indexOf('### A.2'));
  return [...part.matchAll(/^\| (CM-[A-Z]+-\d{3}) \| ([^|]+) \| ([^|]+) \| ((WARN: )?[^|]*Added in 1\.8\.0[^|]*) \|/gm)]
    .map((m) => ({ id: m[1], gates: m[2].trim().split(', '), level: m[5] ? 'WARN' : 'ERROR' }));
})();
const A3_NEW = (() => {
  const part = SPEC.slice(SPEC.indexOf('**Rules drafted for 1.8.0 (section 31)'), SPEC.indexOf('## Appendix B'));
  return [...part.matchAll(/^\| (CM-[A-Z]+-\d{3}) \| ([^|]+) \| ([^|]+) \| (ERROR|WARN) \| (critical|high|medium|low) \| ([^|]+) \|/gm)]
    .map((m) => ({ id: m[1], gates: m[2].trim().split(', '), level: m[4], severity: m[5], after: m[6].trim() }));
})();

test('cm rules --json: 195 v1, 8 alias, 35 later (PLAN step 57; SPEC 31.13; CM-LOCK-047 since PLAN step 62, CM-LOCK-048 since step 63, CM-LOCK-049 since D-320, CM-LOCK-050 since D-324, CM-UI-024 since D-327, CM-LOCK-051 and CM-UI-025 since D-328, CM-REPLAY-017 since D-333)', () => {
  const r = cm('rules', '--json');
  assert.equal(r.status, 0, r.stderr);
  const n = {};
  for (const l of r.stdout.trimEnd().split('\n')) { const x = JSON.parse(l); n[x.status] = (n[x.status] ?? 0) + 1; }
  assert.deepEqual(n, { v1: 195, alias: 8, later: 35 });
});

test('the 42 rows of 1.8.0: 41 v1 rows in SPEC A.1 and CM-FACT-009 later in A.3, with their gates and level, and a harm line', () => {
  assert.equal(A1_NEW.length, 41);
  assert.deepEqual(A3_NEW.map((r) => [r.id, r.after]), [['CM-FACT-009', 'later']]);
  for (const row of [...A1_NEW, ...A3_NEW]) {
    const r = ruleById(row.id);
    assert.ok(r, row.id);
    assert.equal(r.status, row.id === 'CM-FACT-009' ? 'later' : 'v1', row.id);
    assert.deepEqual(r.gates, row.gates, row.id);
    assert.equal(r.level, row.level, row.id);
    assert.match(r.harm, /^If the user trusts this, /, row.id);
  }
  assert.ok(RULES.every((r) => r.harm.startsWith('If the user trusts this, ')));
  // CM-REPAIR-008 carries the owner's decision (D-128); CM-LOCK-046 the general reason and the protest trigger (D-127).
  assert.match(ruleById('CM-REPAIR-008').title, /no hand-off card unless a trigger fired/);
  assert.match(ruleById('CM-LOCK-046').title, /general reason needs an approved decision.*'protest' trigger/);
});

test('reported(): v1 always, later only with includeLater, alias and unknown never', () => {
  assert.equal(reported('CM-LOCK-001'), true);
  assert.equal(reported('CM-FACT-001'), true);
  assert.equal(reported('CM-FACT-009'), false);
  assert.equal(reported('CM-FACT-009', { includeLater: true }), true);
  assert.equal(reported('CM-REPAIR-003', { includeLater: true }), false);
  assert.equal(reported('CM-NOPE-001', { includeLater: true }), false);
});

// ---------------------------------------------------------------------------------------------------------------------
// CLI stubs

test('every 1.8.0 verb is built: a bare call is refused with exit 2; all answer --help', () => {
  // Built in waves 2 to 4 (steps 45, 50, 51, 53, 55, 56): a call without its sub-command, runs, transcripts, logs or
  // analytics store is a usage error, exit 2.
  for (const [verb, re] of [['report', /a sub-command is required/], ['discover', /run cm analyse first/], ['terms', /a sub-command is required/], ['live', /--runs <n> is required/], ['advise', /--transcripts '<glob>' is required/], ['analyse', /--logs <dir> is required/]]) {
    const r = cm(verb, '--bot', 'examples/makerspace');
    assert.equal(r.status, 2, verb);
    assert.match(r.stderr, re, verb);
    assert.equal(cm(verb, '--help').status, 0, verb);
  }
  // Without its locks, a built measurement verb refuses before sending anything (no CI, no model variables).
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'CI' && !/^CM_(LIVE|MODEL|ADVISOR|RUNTIME)/.test(k)));
  const bare = (...a) => spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), ...a], { encoding: 'utf8', env });
  const adv = bare('advise', '--bot', 'examples/makerspace', '--transcripts', 'transcripts/*.json');
  assert.equal(adv.status, 2, adv.stdout + adv.stderr);
  assert.match(adv.stderr, /refused, nothing sent/);
  const live = bare('live', '--bot', 'examples/makerspace', '--runs', '1');
  assert.equal(live.status, 2, live.stdout + live.stderr);
  assert.match(live.stderr, /refused: set CM_LIVE=1/);
  const help = cm('--help');
  for (const v of ['report', 'terms', 'analyse', 'discover', 'live', 'advise']) assert.match(help.stdout, new RegExp(`\\n  ${v} `), v);
});

// ---------------------------------------------------------------------------------------------------------------------
// CM-META-009 in cm contract-guard

const guardOnCopy = (edit) => withTempDir('cm-found-guard-', (dir) => {
  for (const f of ['CONTRACT.md', 'package.json', 'bin', 'scripts', 'references', ...readdirSync(ROOT).filter((x) => x.endsWith('.schema.json'))]) copyTree(join(ROOT, f), join(dir, f));
  edit(dir);
  return spawnSync(process.execPath, [join(ROOT, 'bin', 'cm.mjs'), 'contract-guard', '--root', dir], { encoding: 'utf8' });
});
const prepend = (dir, file, line) => { const p = join(dir, file); writeFileSync(p, `${line}\n${readFileSync(p, 'utf8')}`); };
const meta9 = (r, re) => {
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /\[ERROR\] CM-META-009 — measurement: /);
  assert.match(r.stdout, re);
};

test('CM-META-009: the engine passes the measurement section', () => {
  const r = cm('contract-guard');
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /imports, measurement, severity\)/);
});

test('CM-META-009: a planted import of scripts/lib/advisory.mjs in g2.mjs fails', () => {
  meta9(guardOnCopy((d) => prepend(d, 'scripts/lib/g2.mjs', "import { stable } from './advisory.mjs';")), /scripts\/lib\/g2\.mjs reaches the measurement module scripts\/lib\/advisory\.mjs/);
});

test('CM-META-009: a gate part reaching analytics through a helper, and verify reaching the live script, fail', () => {
  meta9(guardOnCopy((d) => {
    writeFileSync(join(d, 'scripts', 'lib', 'zz-help.mjs'), "export { metrics } from './analytics.mjs';\n");
    prepend(d, 'scripts/lib/g2-voice.mjs', "import { metrics } from './zz-help.mjs';");
  }), /scripts\/lib\/g2-voice\.mjs reaches the measurement module scripts\/lib\/analytics\.mjs/);
  meta9(guardOnCopy((d) => prepend(d, 'scripts/verify.mjs', "const lazy = () => import('./live.mjs');")), /scripts\/verify\.mjs reaches the measurement module scripts\/live\.mjs/);
});

test('CM-META-009: an import of a measurement module that does not exist yet still fails', () => {
  meta9(guardOnCopy((d) => {
    rmSync(join(d, 'scripts', 'lib', 'kappa.mjs'));
    prepend(d, 'scripts/lib/g4.mjs', "import { cohenKappa } from './kappa.mjs';");
  }), /scripts\/lib\/g4\.mjs reaches the measurement module scripts\/lib\/kappa\.mjs/);
});

test('CM-META-009: advisory.schema.json gaining a verdict property fails, and so does a nested severity', () => {
  meta9(guardOnCopy((d) => {
    const p = join(d, 'advisory.schema.json');
    const s = JSON.parse(readFileSync(p, 'utf8'));
    s.properties.verdict = { enum: ['pass', 'fail'] };
    writeFileSync(p, JSON.stringify(s, null, 2));
  }), /advisory\.schema\.json declares the verdict-like property \/properties\/verdict/);
  meta9(guardOnCopy((d) => {
    const p = join(d, 'live-report.schema.json');
    const s = JSON.parse(readFileSync(p, 'utf8'));
    s.properties.scenarios.items.properties.severity = { type: 'string' };
    writeFileSync(p, JSON.stringify(s, null, 2));
  }), /live-report\.schema\.json declares the verdict-like property \/properties\/scenarios\/items\/properties\/severity/);
});

// ---------------------------------------------------------------------------------------------------------------------
// Gate hooks, in a temp copy of the engine whose stub parts return findings.

let ENGINE;
before(() => {
  ENGINE = tempDir('cm-found-engine-');
  for (const f of ['package.json', 'bin', 'scripts', 'references', ...readdirSync(ROOT).filter((x) => x.endsWith('.schema.json'))]) copyTree(join(ROOT, f), join(ENGINE, f));
  symlinkSync(join(ROOT, 'node_modules'), join(ENGINE, 'node_modules'));
  // Each plant is a guarded early return at the top of the part's entry function, live only while FOUNDATION_PART names
  // it, so a built part can still be planted and one gate's plant never fails another gate first (F-067).
  const plant = (file, signature, part, rule, extra = '') => {
    const p = join(ENGINE, 'scripts', 'lib', file);
    const src = readFileSync(p, 'utf8');
    assert.equal(src.split(signature).length, 2, `${file}: the entry ${signature} appears once`);
    writeFileSync(p, src.replace(signature, `${signature}\n  if (process.env.FOUNDATION_PART === '${part}') return { findings: [{ rule: process.env.FOUNDATION_RULE ?? '${rule}', level: process.env.FOUNDATION_LEVEL, detail: 'planted by the foundation test'${extra} }] };`));
  };
  plant('g0-voice.mjs', 'export function checkVoice(lock, ctx) {', 'g0-voice', 'CM-LOCK-046', ", pointer: '/approved_content/0'");
  plant('g2-voice.mjs', 'export function judgeVoice(tc) {', 'g2-voice', 'CM-REPAIR-008');
  plant('g2-terms.mjs', 'export function judgeTermsProp(pc) {', 'g2-terms', 'CM-TERM-007');
  plant('g4-types.mjs', 'export function judgeTypeFloor({ lock, runs } = {}) {', 'g4-types', 'CM-REPLAY-014');
  plant('derive/index.mjs', 'export function checkDerived(lock, files) {', 'derive', 'CM-DERIVE-009', ", file: 'system-prompt.en.md'");
  // Since PLAN step 57 the planted rules are v1; the copy registers them `later` again, so the hooks are still proven to
  // keep a later rule's finding only with includeLater (D-119).
  const rules = join(ENGINE, 'scripts', 'lib', 'rules.mjs');
  let src = readFileSync(rules, 'utf8');
  for (const id of ['CM-LOCK-046', 'CM-REPAIR-008', 'CM-TERM-007', 'CM-REPLAY-014', 'CM-DERIVE-009']) {
    const re = new RegExp(`(\\{id: "${id}",[^\\n]*?)status: "v1"`);
    assert.match(src, re, id);
    src = src.replace(re, '$1status: "later"');
  }
  writeFileSync(rules, src);
});
after(() => { if (ENGINE) removeTempDir(ENGINE); });

/** Run `code` (an ES module body with `lib` = the temp engine's scripts/lib URL) and return its JSON output. */
function inEngine(code, env = {}) {
  const lib = pathToFileURL(join(ENGINE, 'scripts', 'lib')).href;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `const lib = ${JSON.stringify(lib)};\n${code}`], { encoding: 'utf8', cwd: ROOT, env: { ...process.env, ...env } });
  if (r.status !== 0) return { error: r.stderr };
  return JSON.parse(r.stdout);
}
const MKP = { dir: join(ROOT, 'examples/makerspace'), lockPath: join(ROOT, 'examples/makerspace/conversation-lock.json'), shaPath: join(ROOT, 'examples/makerspace/conversation-lock.sha256') };
const runG0Code = (opts) => `const { runG0 } = await import(lib + '/g0.mjs');
const r = runG0(${JSON.stringify(MKP)}, ${JSON.stringify(opts)});
process.stdout.write(JSON.stringify(r.findings.filter((f) => f.level === 'ERROR').map((f) => f.rule)));`;
// Only ERRORs are compared (an older lock gets one SKIP per 1.5.0+ rule from the built parts).

test('G0 hook: a later rule\'s finding is kept only with includeLater; a foreign rule throws', () => {
  const on = { FOUNDATION_PART: 'g0-voice' };
  assert.deepEqual(inEngine(runG0Code({}), on), []);
  assert.deepEqual(inEngine(runG0Code({ includeLater: true }), on), ['CM-LOCK-046']);
  assert.match(inEngine(runG0Code({ includeLater: true }), { ...on, FOUNDATION_RULE: 'CM-FACT-001' }).error, /G0 part checkVoice returned a finding of CM-FACT-001/);
});

const judgeCode = (fn, file, opts) => `const m = await import(lib + '/${fn === 'judgeUi' ? 'g3' : 'g2'}.mjs');
import { readFileSync } from 'node:fs';
const dir = ${JSON.stringify(join(ROOT, 'examples/makerspace'))};
const lock = JSON.parse(readFileSync(dir + '/conversation-lock.json', 'utf8'));
const lockHash = readFileSync(dir + '/conversation-lock.sha256', 'utf8').slice(0, 64);
const r = m.${fn}({ lock, lockHash, file: 't.json', bytes: readFileSync(dir + '/transcripts/${file}'), ...${JSON.stringify(opts)} });
const fs = ${fn === 'judgeUi' ? 'r.g3' : 'r.findings'};
process.stdout.write(JSON.stringify([...new Set(fs.filter((f) => f.level === 'ERROR').map((f) => f.rule))]));`;

test('G2 hook: a later rule\'s finding is kept only with includeLater; a foreign rule throws', () => {
  const on = { FOUNDATION_PART: 'g2-voice' };
  assert.deepEqual(inEngine(judgeCode('judgeTranscript', 'mk-hours-en.json', {}), on), []);
  assert.deepEqual(inEngine(judgeCode('judgeTranscript', 'mk-hours-en.json', { includeLater: true }), on), ['CM-REPAIR-008']);
  assert.match(inEngine(judgeCode('judgeTranscript', 'mk-hours-en.json', { includeLater: true }), { ...on, FOUNDATION_RULE: 'CM-TERM-007' }).error, /G2 part judgeVoice returned a finding of CM-TERM-007/);
});

test('G3 hook: a model-written prop reaches the prop parts in CM-UI-003\'s code path', () => {
  const on = { FOUNDATION_PART: 'g2-terms' };
  assert.deepEqual(inEngine(judgeCode('judgeUi', 'mk-book-en.json', {}), on), []);
  assert.deepEqual(inEngine(judgeCode('judgeUi', 'mk-book-en.json', { includeLater: true }), on), ['CM-TERM-007']);
});

test('G4 hook: judgeSuite keeps CM-REPLAY-014 only with includeLater', () => {
  const code = (opts) => `const { judgeSuite } = await import(lib + '/g4.mjs');
import { readFileSync } from 'node:fs';
const lock = JSON.parse(readFileSync(${JSON.stringify(MKP.lockPath)}, 'utf8'));
process.stdout.write(JSON.stringify(judgeSuite({ lock, runs: [], ...${JSON.stringify(opts)} }).map((f) => f.rule)));`;
  const on = { FOUNDATION_PART: 'g4-types' };
  assert.deepEqual(inEngine(code({}), on), []);
  assert.deepEqual(inEngine(code({ includeLater: true }), on), ['CM-REPLAY-014']);
});

test('G1 hook: cm derive --check reports checkDerived findings for a v1 rule only', () => {
  const bot = botTreeCopy(join(ROOT, 'examples', 'makerspace'), 'cm-found-g1-');
  try {
    const run = (part = 'derive') => spawnSync(process.execPath, [join(ENGINE, 'bin', 'cm.mjs'), 'derive', '--bot', bot, '--check', '--json'], { encoding: 'utf8', env: { ...process.env, FOUNDATION_PART: part } });
    const later = run();
    assert.equal(later.status, 0, later.stdout + later.stderr);
    const rules = join(ENGINE, 'scripts', 'lib', 'rules.mjs');
    const src = readFileSync(rules, 'utf8');
    writeFileSync(rules, src.replace(/(\{id: "CM-DERIVE-009",[^\n]*?)status: "later"/, '$1status: "v1"'));
    try {
      const v1 = run();
      assert.equal(v1.status, 1, v1.stdout);
      assert.deepEqual([...new Set(v1.stdout.trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.type === 'finding' && x.level === 'ERROR').map((x) => x.rule))], ['CM-DERIVE-009']);
      // Unplanted, the real check passes the makerspace (schema 1.5.0 since PLAN step 57: every register's example is in
      // the prompt); an older lock's SKIP (D-160) is pinned by fixtures/voice/voice.test.mjs.
      const clean = run('none');
      assert.equal(clean.status, 0, clean.stdout);
      assert.deepEqual(clean.stdout.trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.type === 'finding' && (x.rule === 'CM-DERIVE-009' || x.level === 'ERROR')).map((x) => [x.rule, x.level]), []);
    } finally { writeFileSync(rules, src); }
  } finally { removeTempDir(bot); }
});

// ---------------------------------------------------------------------------------------------------------------------
// Negatives

test('judgeFixture judges a row by its gate in any area, with or without includeLater', async () => {
  const lockRow = readManifests(join(ROOT, 'fixtures')).find((r) => r.area === 'lock' && r.rule === 'CM-LOCK-007');
  assert.equal(await judgeFixture(lockRow), null);
  assert.equal(await judgeFixture(lockRow, { includeLater: true }), null);
  await withTempDir('cm-found-neg-', async (dir) => {
    mkdirSync(join(dir, 'grp'));
    copyTree(join(ROOT, 'fixtures', 'lock', 'CM-LOCK-007'), join(dir, 'grp', 'case-1'));
    const row = { id: 'case-1', rule: 'CM-LOCK-007', gate: 'G0', exit: 1, minCount: 1, area: 'grp' };
    assert.equal(await judgeFixture(row, { fixturesDir: dir }), null);
    assert.match(await judgeFixture({ ...row, rule: 'CM-LOCK-009' }, { fixturesDir: dir }), /fires \[CM-LOCK-007\], not only CM-LOCK-009/);
    assert.match(await judgeFixture({ ...row, gate: undefined }, { fixturesDir: dir }), /no runner for gate/);
  });
});

test('cm negatives counts a later rule\'s row without judging it; the group test judges it with includeLater', async () => {
  await withTempDir('cm-found-neg2-', async (dir) => {
    copyTree(join(ROOT, 'fixtures'), dir);
    mkdirSync(join(dir, 'grp'));
    const row = { id: 'missing-on-purpose', rule: 'CM-FACT-009', gate: 'G2', exit: 1, minCount: 1, planted: 'none: the folder is absent' };
    writeFileSync(join(dir, 'grp', 'manifest.json'), JSON.stringify({ fixtures: [row] }));
    const r = cm('negatives', '--fixtures', dir);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    // The tree already holds the later rows of the wave-2 groups: one more than those (counted from the manifests).
    const later = readManifests(join(ROOT, 'fixtures')).filter((x) => ruleById(x.rule)?.status === 'later').length;
    assert.match(r.stdout, new RegExp(`, ${later + 1} of later rules not judged`));
    assert.match(await judgeFixture({ ...row, area: 'grp' }, { fixturesDir: dir, includeLater: true }), /fixture folder grp\/missing-on-purpose is missing/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Change classes (SPEC 31.0), the copy list, the protest baseline, .gitignore

test('change classes of SPEC 31.0', () => {
  // On a schema 1.3.0 makerspace (fixtures/bases/makerspace-1.3): the current one has these fields since PLAN step 57.
  const base = read('fixtures/bases/makerspace-1.3/conversation-lock.json');
  const cls = (edit, from = base) => { const b = structuredClone(from); edit(b); return changeClass(from, b).class; };
  const fact = () => base.facts.findIndex((x) => x.value);
  assert.equal(cls((l) => { l.facts[fact()].key = 'induction.length'; }), 'patch');
  assert.equal(cls((l) => { l.facts[fact()].criticality = 'safety'; }), 'patch');
  assert.equal(cls((l) => { l.facts[fact()].source_version = { label: 'v2' }; }), 'patch');
  assert.equal(cls((l) => { l.facts[fact()].provenance.bound = [{ source_id: 's', sha256: 'a'.repeat(64) }]; }), 'patch');
  assert.equal(cls((l) => { l.persona.traits[0].behaviour_text = { en: 'Plain.' }; }), 'patch');
  assert.equal(cls((l) => { l.facts[fact()].certainty = { class: 'approximate', cue: { en: 'about' } }; }), 'major');
  assert.equal(cls((l) => { l.facts[fact()].companions = [{ id: 'g', anchors: { en: ['guardian'] } }]; }), 'major');
  assert.equal(cls((l) => { l.facts[fact()].status = 'superseded'; }), 'major');
  assert.equal(cls((l) => { l.closings = [{ id: 'bye', line_ref: 'x', provenance: l.facts[0].provenance }]; }), 'minor');
  assert.equal(cls((l) => { l.terms.push({ id: 'concept', pref_label: { en: 'induction' }, provenance: l.facts[0].provenance }); }), 'minor');
  assert.equal(cls((l) => { l.approved_content[0].shape = { reason: { en: 'a' }, alternative: { en: 'b' }, person: { text: { en: 'c' }, route: 'handoff' } }; }), 'major');
  const tax = structuredClone(base);
  tax.intent_taxonomy = { nodes: [{ path: 'oos', description: 'Out of scope.' }, { path: 'dialog', description: 'Acts.' }], oos_corpus: { en: [] }, provenance: base.facts[0].provenance };
  assert.equal(cls((l) => { l.intents[0].taxonomy = 'oos'; }), 'minor', 'an intent\'s taxonomy on a lock that had none');
  assert.equal(cls((l) => { l.intents[0].taxonomy = 'oos'; }, tax), 'major', 'once the lock has a taxonomy');
  assert.equal(cls((l) => { l.intent_taxonomy.nodes.push({ path: 'oos.other', description: 'Other.' }); }, tax), 'minor');
  assert.equal(cls((l) => { l.intent_taxonomy.nodes.reverse(); }, tax), 'none', 'nodes are keyed by path');
  assert.equal(cls((l) => { l.intent_taxonomy.nodes[0].description = 'Outside.'; }, tax), 'patch');
  assert.equal(cls((l) => { l.intent_taxonomy.oos_corpus.en.push('Weather?'); }, tax), 'major');
  assert.equal(cls((l) => { l.intent_taxonomy.mappings = [{ from: 'a', to: ['b'], relation: 'exactMatch', date: '2026-12-01', change_note: 'x', decision_id: 'DEC-001' }]; }, tax), 'patch');
  const reg = structuredClone(base);
  reg.registers = [{ id: 'calm', when: 'upset', applies_to: {}, provenance: base.facts[0].provenance }];
  assert.equal(cls((l) => { l.registers[0].example = { en: 'I hear you.' }; }, reg), 'minor');
  assert.equal(cls((l) => { l.registers[0].when_text = { en: 'When upset.' }; }, reg), 'patch');
  const ex = structuredClone(reg);
  ex.registers[0].example = { en: 'I hear you.' };
  assert.equal(cls((l) => { l.registers[0].example.en = 'I hear you, really.'; }, ex), 'major');
});

test('the generated app copies markers, certainty and repairs (SPEC 31.1, 31.2)', () => {
  const mods = engineModules();
  for (const m of ['markers', 'certainty', 'repairs']) assert.ok(mods.includes(m), m);
  for (const m of ['analytics', 'discover', 'stats', 'advisory', 'kappa']) assert.ok(!mods.includes(m), m);
});

test('D-128: the en baseline protest corpus has at least 10 sentences each way, and a plain protest recogniser passes it', () => {
  const b = baselinesFor('en').protest;
  // 1.8.1 (M6-EVAL E6-10, D-271): paraphrases and question-form negatives were added to measure recall.
  assert.ok(b.must_match.length >= 10);
  assert.ok(b.must_not_match.length >= 10);
  const rec = {
    phrases: { en: ['not fair', 'unfair', 'ridiculous', 'makes no sense', 'annoyed', 'frustrating', 'useless', 'no help at all', 'unacceptable', "don't accept that", 'kidding me', 'angry', 'absurd', 'is a joke', 'furious', 'waste of time', 'seriously', 'thanks for nothing'] },
    negations: { en: ['not annoyed', 'not angry'] },
    corpus: { must_match: { en: [] }, must_not_match: { en: [] } },
  };
  assert.deepEqual(corpusFailures(rec, 'en', [], b, { protest: true }), []);
  const loose = { ...rec, phrases: { en: [...rec.phrases.en, 'fair'] } };
  assert.ok(corpusFailures(loose, 'en', [], b, { protest: true }).length, 'a recogniser that fires on "fair" fails the baseline');
});

test('the analytics store is gitignored, and every 1.8.0 module loads with its documented entry points', async () => {
  assert.match(readFileSync(join(ROOT, '.gitignore'), 'utf8'), /^\.analytics\/$/m);
  const want = {
    markers: ['markersIn', 'claimWindow', 'quotedSpans', 'stopWords'], repairs: ['findRepairs'], certainty: ['certaintyClass', 'judgeSentence', 'guardSentence'],
    terms: ['isConcept', 'labelsOf', 'labelHits', 'narrowerOf', 'expandProposal'], taxonomy: ['nodesOf', 'leaves', 'levels', 'intentPath'],
    collisions: ['routingRecognisers', 'matrix', 'phraseContains'], severity: ['loadSeverityTable', 'severityOf', 'checkTable'],
    analytics: ['redact', 'ingest', 'metrics', 'refinementQueue', 'releaseDiff'], discover: ['ngrams', 'cluster', 'proposal'],
    stats: ['wilson95', 'passK', 'consistency', 'label'], advisory: ['loadCriteria', 'refusal', 'supported', 'stable'], kappa: ['cohenKappa'],
    'g0-facts': ['checkFacts'], 'g0-terms': ['checkTerms'], 'g0-intents': ['checkIntents'], 'g0-voice': ['checkVoice'], 'g0-closings': ['checkClosings'],
    'g2-attrib': ['judgeAttribution', 'judgeAttributionProp'], 'g2-terms': ['judgeTermsText', 'judgeTermsProp'], 'g2-voice': ['judgeVoice'],
    'g4-types': ['judgeTypedRun', 'judgeTypeFloor'], 'coverage-types': ['typeFloorItems', 'typesCovered', 'typeFloor'],
  };
  for (const [m, fns] of Object.entries(want)) {
    const mod = await import(pathToFileURL(join(ROOT, 'scripts', 'lib', `${m}.mjs`)).href);
    for (const f of fns) assert.equal(typeof mod[f], 'function', `${m}.${f}`);
    // v1 since PLAN step 57 (CM-FACT-009 has no part and stays later).
    if (m.startsWith('g')) for (const id of mod.RULE_IDS ?? []) assert.equal(ruleById(id)?.status, 'v1', `${m} ${id}`);
  }
  assert.equal((await import('../../scripts/lib/certainty.mjs')).certaintyClass({}), 'firm');
  assert.equal((await import('../../scripts/lib/terms.mjs')).isConcept({ pref_label: { en: 'x' } }), true);
});
