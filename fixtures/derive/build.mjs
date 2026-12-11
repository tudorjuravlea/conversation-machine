#!/usr/bin/env node
// build.mjs — the G1 negative fixtures (SPEC 11.4, 19): one bot folder per G1 rule. Since PLAN step 15 they are built
// at test time into a temp folder (buildFixture), not committed: each copied the 90 KB makerspace lock and its derived
// tree, and the four of them held 600 KB of the release tree's 5 MiB budget (F-016, F-019). CM-DERIVE-004's fixture is
// built by fixtures/derive/g1-app.test.mjs (it needs `cm generate`).
//
// Each folder is a copy of fixtures/bases/makerspace-1.3 (lock, hash, sources, interview; no transcripts, no .lock-history) with a
// derived/ tree from `derive`, and exactly one planted fault:
//   CM-DERIVE-001  one byte of derived/system-prompt.en.md is changed after deriving;
//   CM-GROUND-002  a tool description carries a digit, so the derived prompt does too;
//   CM-DERIVE-007  a new read tool whose output_schema is the empty object, so its generated outputSchema is empty;
//   CM-DERIVE-008  an internal-only topic that a scope entry also names, so the prompt carries it (1.3.0).
// A patched lock is written canonically with its own hash file, so G0 still passes. manifest.json lists
// { id, rule, gate, planted, minCount, temp }. `node fixtures/derive/build.mjs` rewrites manifest.json;
// `node fixtures/derive/build.mjs <dir>` also writes every fixture folder under <dir> for inspection.
import { cpSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalBytes, sha256 } from '../../scripts/lib/canonical.mjs';
import { deriveFiles } from '../../scripts/lib/derive/index.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const EX = join(HERE, '..', 'bases', 'makerspace-1.3'); // the pre-1.4.0 makerspace (PLAN step 35): the fixtures plant one derived-file fault each
const PROV = { class: 'owner', decided: '2026-12-01', interview_ids: ['int-01#q15'] };

// [rule, planted fault, patchLock(lock) | null, patchDerived(dir) | null]
export const FIXTURES = [
  ['CM-DERIVE-001', 'one byte of derived/system-prompt.en.md was edited by hand ("Role" became "Rolf")', null, (dir) => {
    const p = join(dir, 'derived', 'system-prompt.en.md');
    writeFileSync(p, readFileSync(p, 'utf8').replace('## Role', '## Rolf'));
  }],
  ['CM-GROUND-002', 'the list_induction_slots description says "the next 5 slots", so the prompt carries a digit', (l) => {
    l.tools.find((t) => t.id === 'list_induction_slots').description.en = 'Lists the next 5 safety induction slots that still have free spaces.';
  }, null],
  ['CM-DERIVE-007', 'a new read tool count_visitors declares an output_schema with no properties', (l) => {
    l.tools.push({ id: 'count_visitors', description: { en: 'Counts the visitors on site.' }, effect: 'read', callable_by: ['model'],
      input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
      output_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
      adapter: { query: 'count_visitors' }, max_calls_per_turn: 1, provenance: PROV });
  }, null],
  ['CM-DERIVE-008', 'an internal fact holds topic "selection" alone, and a new scope.in entry is also called "selection", so the prompt names the internal-only topic', (l) => {
    l.facts.push({ id: 'fact.selection.weight', topic: 'selection', status: 'known', visibility: 'internal',
      statement: { en: 'Returning members are weighted first when places are short.' }, provenance: PROV });
    l.scope.in.push({ id: 'selection', description: 'How places are shared.', intents: [], provenance: PROV });
  }, null],
];

/** Write the fixture of `rule` into `dir` (a copy of the makerspace with its one planted fault). */
export function buildFixture(rule, dir) {
  const [, planted, patchLock, patchDerived] = FIXTURES.find((f) => f[0] === rule);
  mkdirSync(dir, { recursive: true });
  for (const f of ['conversation-lock.json', 'conversation-lock.sha256', 'sources', 'capture']) cpSync(join(EX, f), join(dir, f), { recursive: true });
  const lock = parseStrict(readFileSync(join(dir, 'conversation-lock.json')));
  let hash = readFileSync(join(dir, 'conversation-lock.sha256'), 'utf8').slice(0, 64);
  if (patchLock) {
    patchLock(lock);
    const bytes = canonicalBytes(lock);
    hash = sha256(bytes);
    writeFileSync(join(dir, 'conversation-lock.json'), bytes);
    writeFileSync(join(dir, 'conversation-lock.sha256'), `${hash}  conversation-lock.json\n`);
  }
  for (const [path, bytes] of deriveFiles(lock, hash)) {
    mkdirSync(dirname(join(dir, 'derived', path)), { recursive: true });
    writeFileSync(join(dir, 'derived', path), bytes);
  }
  if (patchDerived) patchDerived(dir);
  writeFileSync(join(dir, 'NOTE.md'), `# ${rule} negative fixture\n\nA copy of \`fixtures/bases/makerspace-1.3\` with one planted fault: ${planted}.\n\n\`cm derive --bot <this folder> --check\` must report ${rule} and no other rule.\n`);
  return dir;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  const manifest = FIXTURES.map(([rule, planted]) => ({ id: rule, rule, gate: 'G1', planted, minCount: 1 }));
  manifest.push({ id: 'CM-DERIVE-004', rule: 'CM-DERIVE-004', gate: 'G1', planted: 'app/middleware.ts added, or one template file edited, after cm generate; the app is generated into a temp copy of the makerspace by fixtures/derive/g1-app.test.mjs (generated apps are not committed)', minCount: 1, temp: true, test: 'g1-app.test.mjs' });
  writeFileSync(join(HERE, 'manifest.json'), JSON.stringify({ fixtures: manifest, later: [] }, null, 2) + '\n');
  if (out) for (const [rule] of FIXTURES) { rmSync(join(out, rule), { recursive: true, force: true }); buildFixture(rule, join(out, rule)); }
  process.stdout.write(`wrote manifest.json${out ? ` and ${FIXTURES.length} fixtures under ${out}` : ''}\n`);
}
