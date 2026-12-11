import { execFileSync } from 'node:child_process';
// docs.test.mjs — PLAN steps 23 and 58: the user docs say only what is true of this build.
//
// Proves, for README.md, GUIDE.md and FAQ.md: every `cm <verb>` / `node bin/cm.mjs <verb>` names a verb of the
// dispatcher, and every `--flag` given to it appears in that verb's own `--help`; every rule id is in the registry;
// the registry counts the README states equal `cm rules --json`; every repository path quoted in backticks exists.
// Placeholders (`<dir>`, `../my-bot`) and paths under /tmp are not checked: they belong to the reader's machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CM = join(ROOT, 'bin', 'cm.mjs');
const cm = (...args) => spawnSync(process.execPath, [CM, ...args], { encoding: 'utf8', cwd: ROOT });
const DOCS = ['README.md', 'GUIDE.md', 'FAQ.md'];
const text = (f) => readFileSync(join(ROOT, f), 'utf8');

const help = cm('--help').stdout;
const VERBS = new Set([...help.matchAll(/^ {2}([a-z][a-z-]+) {2,}/gm)].map((m) => m[1]));
const helpOf = new Map();
const verbHelp = (verb) => {
  if (!helpOf.has(verb)) { const r = cm(verb, '--help'); helpOf.set(verb, r.stdout + r.stderr); }
  return helpOf.get(verb);
};

/** Every command written in a doc: the words after `cm` or `node bin/cm.mjs`, up to the end of the command. */
function commands(doc) {
  const out = [];
  const joined = doc.replace(/\\\n\s*/g, ' ');
  for (const m of joined.matchAll(/(?:node bin\/cm\.mjs|(?<![\w/.-])cm)\s+([a-z][a-z-]+)([^\n`|;&)]*)/g)) {
    out.push({ verb: m[1], rest: m[2], at: m[0] });
  }
  return out;
}

test('every documented command names a verb of the dispatcher, with flags its help lists', () => {
  assert.ok(VERBS.has('verify') && VERBS.has('report'), 'cm --help lists the verbs');
  for (const f of DOCS) {
    for (const c of commands(text(f))) {
      if (['is', 'the', 'and', 'or'].includes(c.verb)) continue; // prose, not a command
      assert.ok(VERBS.has(c.verb), `${f}: "${c.at.trim()}" names no verb of cm`);
      for (const [flag] of c.rest.matchAll(/--[a-z][a-z-]*/g)) {
        if (flag === '--help' || flag === '--json') continue; // every verb takes both (README, Commands)
        assert.ok(verbHelp(c.verb).includes(flag), `${f}: "${c.at.trim()}": ${flag} is not in cm ${c.verb} --help`);
      }
    }
  }
});

test('every rule id the docs name is in the registry', () => {
  const ids = new Set(cm('rules', '--json').stdout.trim().split('\n').map((l) => JSON.parse(l).id));
  for (const f of DOCS) {
    for (const [id] of text(f).matchAll(/CM-[A-Z]+-\d{3}/g)) assert.ok(ids.has(id), `${f}: ${id} is not a rule`);
  }
});

test('the registry counts in the README equal cm rules --json', () => {
  const n = { v1: 0, alias: 0, later: 0 };
  for (const l of cm('rules', '--json').stdout.trim().split('\n')) n[JSON.parse(l).status] += 1;
  const m = text('README.md').match(/(\d+) v1 rules, (\d+) aliases, (\d+) later/);
  assert.ok(m, 'README states the registry counts');
  assert.deepEqual([+m[1], +m[2], +m[3]], [n.v1, n.alias, n.later]);
});

// A path git ignores is output a documented command writes (.report/, a generated app): it exists only after that
// command ran, so it is not a broken reference (F-113).
function generated(p) {
  // Both forms: a directory pattern such as `examples/*/app/` matches only `p/` when the folder is absent (clean CI).
  for (const q of [p, p.replace(/\/$/, '') + '/']) {
    try { execFileSync('git', ['check-ignore', '-q', '--no-index', q], { cwd: ROOT, stdio: 'ignore' }); return true; } catch {}
  }
  return false;
}

test('every repository path the docs quote exists', () => {
  const roots = /^(docs|references|examples|fixtures|scripts|runtime|bin|skill-scaffold)\//;
  for (const f of DOCS) {
    for (const [, p] of text(f).matchAll(/`([A-Za-z0-9_.\/-]+)`/g)) {
      if (!roots.test(p) || p.includes('<')) continue;
      if (generated(p)) continue; // git-ignored output a documented command writes (e.g. .report/); CI has none of it
      assert.ok(existsSync(join(ROOT, p)), `${f}: \`${p}\` does not exist`);
    }
  }
});
