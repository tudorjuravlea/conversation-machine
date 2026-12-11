#!/usr/bin/env node
// build.mjs — writes the fact fixtures (PLAN step 52; SPEC 31.1 A1 to A6): fixtures/fact/base/, a clean lock of schema
// 1.5.0 whose facts carry keys, a supersession, a certainty class, a companion and `provenance.bound`, and
// fixtures/fact/<id>/, one per row of manifest.json, each the base with one planted fault. The rows are later rules
// until PLAN step 57, so they are judged by fixtures/fact/fact.test.mjs through judgeFixture(row, { includeLater: true })
// (D-119).
//
// The base is fixtures/intent/base (fixtures/lock/minimal moved to 1.5.0 with a taxonomy and refusal shapes, so every
// other 1.5.0+ G0 rule is clean) plus one source, sources/website/fees.md (FEES below), and four facts on topic `fees`:
//   - fact.fee        membership.fee 25.00 EUR, restated from "20.00 EUR, no, 25.00 EUR" (the later figure of a
//                     repair), supersedes fact.fee.2025, financial;
//   - fact.fee.2025   membership.fee 22.00 EUR, status superseded, dated before fact.fee;
//   - fact.induction  induction.length 90 min, approximate with the cue "about", in its statement and display;
//   - fact.age        member.min_age 16, a companion "guardian" anchored in its statement, legal.
// Every fact citing fees.md carries `provenance.bound` with the source's current hash (what `cm freeze` writes).
// Re-run: node fixtures/fact/build.mjs (locks are written canonically with their hash files; no .lock-history).
import { cpSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const INTENT = join(HERE, '..', 'intent', 'base');
export const FEES = [
  '# Desk fees',
  '',
  '## Membership',
  '',
  'Membership costs 20.00 EUR, no, 25.00 EUR a month.',
  '',
  'Membership cost 22.00 EUR a month in 2025.',
  '',
  '## Induction',
  '',
  'The induction takes about 90 minutes.',
  '',
  'A refresher takes 60 minutes.',
  '',
  '## Workshops',
  '',
  'The workshop fee is 15.00 EUR, sorry, the deposit is 30.00 EUR.',
  '',
  '## Age',
  '',
  'Members under 16 need a guardian and a signed form.',
  '',
].join('\n');
const FEES_SHA = sha256(Buffer.from(FEES));
const SID = 'src.site.fees';
const D = '2026-12-01';
const prov = (cls, quote) => ({ class: cls, decided: D, source_ids: [SID], spans: [{ source_id: SID, quote }], bound: [{ source_id: SID, sha256: FEES_SHA }] });
const fact = (l, id) => l.facts.find((f) => f.id === id);

function base() {
  const l = parseStrict(readFileSync(join(INTENT, 'conversation-lock.json')));
  l.meta = { ...l.meta, id: 'fact-desk', name: 'Fact test desk' };
  l.sources.push({ captured_at: '2026-12-01T00:00:00Z', id: SID, kind: 'website', locator: 'website/fees.md', origin: 'https://desk.example.org/fees', rung: 2, sha256: FEES_SHA, title: 'Desk fees', visibility: 'public' });
  l.facts.push(
    { id: 'fact.fee', topic: 'fees', status: 'known', key: 'membership.fee', criticality: 'financial',
      statement: { en: 'Membership costs 25.00 EUR a month.' },
      value: { type: 'money', canonical: '25.00 EUR', display: { en: '25.00 EUR' } }, labels: { en: ['membership'] },
      supersedes: ['fact.fee.2025'], source_version: { label: '2026 price list', date: '2026-01-01' },
      provenance: prov('restated', 'Membership costs 20.00 EUR, no, 25.00 EUR a month.') },
    { id: 'fact.fee.2025', topic: 'fees', status: 'superseded', key: 'membership.fee',
      statement: { en: 'Membership cost 22.00 EUR a month in 2025.' },
      value: { type: 'money', canonical: '22.00 EUR', display: { en: '22.00 EUR' } }, labels: { en: ['membership'] },
      source_version: { label: '2025 price list', date: '2025-01-01' },
      provenance: prov('verbatim', 'Membership cost 22.00 EUR a month in 2025.') },
    { id: 'fact.induction', topic: 'fees', status: 'known', key: 'induction.length',
      statement: { en: 'The induction takes about 90 minutes.' },
      value: { type: 'duration', canonical: '90 min', display: { en: 'about 90 minutes' } }, labels: { en: ['induction'] },
      certainty: { class: 'approximate', cue: { en: 'about' } },
      provenance: prov('verbatim', 'The induction takes about 90 minutes.') },
    { id: 'fact.age', topic: 'fees', status: 'known', key: 'member.min_age', criticality: 'legal',
      statement: { en: 'Members under 16 need a guardian and a signed form.' },
      value: { type: 'number', canonical: '16', display: { en: '16' } },
      companions: [{ id: 'guardian', anchors: { en: ['guardian', 'signed form'] } }],
      provenance: prov('verbatim', 'Members under 16 need a guardian and a signed form.') },
  );
  return l;
}

// [id, rule, planted, mutate(lock), minCount, exit]
const FIXTURES = [
  ['CM-FACT-001', 'CM-FACT-001', 'fact.fee supersedes fact.fee.2025, which is not marked superseded (status known)', (l) => { fact(l, 'fact.fee.2025').status = 'known'; }, 1, 1],
  ['CM-FACT-001-cycle', 'CM-FACT-001', 'a supersession cycle: fact.fee.2025 also supersedes fact.fee', (l) => { fact(l, 'fact.fee.2025').supersedes = ['fact.fee']; }, 1, 1],
  ['CM-FACT-001-dates', 'CM-FACT-001', 'the superseded fact is dated 2026-06-01, after its superseder (2026-01-01)', (l) => { fact(l, 'fact.fee.2025').source_version.date = '2026-06-01'; }, 1, 1],
  ['CM-FACT-002', 'CM-FACT-002', 'two current facts with key induction.length and values 90 min and 60 min', (l) => {
    l.facts.push({ id: 'fact.refresher', topic: 'fees', status: 'known', key: 'induction.length',
      statement: { en: 'A refresher takes 60 minutes.' },
      value: { type: 'duration', canonical: '60 min', display: { en: '60 minutes' } }, labels: { en: ['refresher'] },
      provenance: prov('verbatim', 'A refresher takes 60 minutes.') });
  }, 1, 1],
  ['CM-FACT-002-key', 'CM-FACT-002', 'fact.age has a value and no key on a schema 1.5.0 lock', (l) => { delete fact(l, 'fact.age').key; }, 1, 1],
  ['CM-FACT-003', 'CM-FACT-003', "fact.induction's bound hash is one source version behind", (l) => { fact(l, 'fact.induction').provenance.bound[0].sha256 = 'a'.repeat(64); }, 1, 1],
  // PLAN step 59 (M6-EVAL E6-06): a repeated span in a schema 1.5.0 entry is refused, so it never passes for an edit.
  ['CM-LOCK-025-duplicate', 'CM-LOCK-025', 'fact.induction cites the same span twice', (l) => { const p = fact(l, 'fact.induction').provenance; p.spans.push(structuredClone(p.spans[0])); }, 1, 1],
  ['CM-FACT-004', 'CM-FACT-004', 'fact.fee states 20.00 EUR, the figure "20.00 EUR, no, 25.00 EUR" corrects', (l) => {
    const f = fact(l, 'fact.fee');
    f.statement.en = 'Membership costs 20.00 EUR a month.';
    f.value = { ...f.value, canonical: '20.00 EUR', display: { en: '20.00 EUR' } };
  }, 1, 1],
  ['CM-FACT-005', 'CM-FACT-005', 'fact.deposit cites "15.00 EUR, sorry, the deposit is 30.00 EUR", an ambiguous repair, and no decision names it (WARN)', (l) => {
    l.facts.push({ id: 'fact.deposit', topic: 'fees', status: 'known', key: 'workshop.deposit',
      statement: { en: 'The workshop deposit is 30.00 EUR.' },
      value: { type: 'money', canonical: '30.00 EUR', display: { en: '30.00 EUR' } }, labels: { en: ['deposit'] },
      provenance: prov('restated', 'The workshop fee is 15.00 EUR, sorry, the deposit is 30.00 EUR.') });
  }, 1, 0],
  ['CM-FACT-006', 'CM-FACT-006', 'fact.induction is approximate with the cue "around", which is not in its statement', (l) => { fact(l, 'fact.induction').certainty.cue.en = 'around'; }, 1, 1],
  ['CM-FACT-007', 'CM-FACT-007', 'fact.induction is firm ("takes 90 minutes") but its source says "about 90 minutes"', (l) => {
    const f = fact(l, 'fact.induction');
    delete f.certainty;
    f.statement.en = 'The induction takes 90 minutes.';
    f.value.display.en = '90 minutes';
    f.provenance.class = 'restated';
  }, 1, 1],
  ['CM-FACT-008', 'CM-FACT-008', 'the companion of fact.age is anchored on "parent", which is not in its statement', (l) => { fact(l, 'fact.age').companions[0].anchors.en = ['parent']; }, 1, 1],
];

function writeBot(dir, lock) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  cpSync(join(INTENT, 'sources'), join(dir, 'sources'), { recursive: true });
  cpSync(join(INTENT, 'capture'), join(dir, 'capture'), { recursive: true });
  writeFileSync(join(dir, 'sources', 'website', 'fees.md'), FEES);
  const rows = parseStrict(readFileSync(join(INTENT, 'sources', 'SOURCES.json'))).sources;
  rows.push({ id: SID, kind: 'website', locator: 'website/fees.md', origin: 'https://desk.example.org/fees', sha256: FEES_SHA, captured_at: '2026-12-01T00:00:00Z', bytes: Buffer.byteLength(FEES) });
  rows.sort((a, b) => (a.id < b.id ? -1 : 1));
  writeFileSync(join(dir, 'sources', 'SOURCES.json'), `${JSON.stringify({ sources: rows }, null, 2)}\n`);
  const bytes = canonicalBytes(lock);
  writeFileSync(join(dir, 'conversation-lock.json'), bytes);
  writeFileSync(join(dir, 'conversation-lock.sha256'), `${sha256(bytes)}  conversation-lock.json\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeBot(join(HERE, 'base'), base());
  const manifest = [];
  for (const [id, rule, planted, mutate, minCount, exit] of FIXTURES) {
    const lock = base();
    mutate(lock);
    const dir = join(HERE, id);
    writeBot(dir, lock);
    writeFileSync(join(dir, 'NOTE.md'), `# ${id} negative fixture\n\nA copy of \`fixtures/fact/base\` with one planted fault: ${planted}.\n\n${rule} is a later rule until PLAN step 57: \`fixtures/fact/fact.test.mjs\` judges this folder with later rules included, and it must report ${rule} (at least ${minCount}) and no other rule, and exit ${exit}.\n`);
    manifest.push({ id, rule, gate: 'G0', files: ['conversation-lock.json'], minCount, planted, exit });
  }
  writeFileSync(join(HERE, 'manifest.json'), JSON.stringify({ base: 'fixtures/fact/base', fixtures: manifest }, null, 2) + '\n');
  process.stdout.write(`wrote the base and ${manifest.length} fixtures\n`);
}
