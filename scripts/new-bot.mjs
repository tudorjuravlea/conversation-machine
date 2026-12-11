// new-bot.mjs — `cm new-bot`: scaffold a bot folder (SPEC 5.2, 20, 21).
//
// Usage:
//   cm new-bot <id> --dir <path> [--name <display name>] [--languages en,es] [--owner-role <role>]
// Refuses when <path> exists at all (even empty). Otherwise:
//   1. copies skill-scaffold/ (every file except its README.md) into <path>;
//   2. renders skill-template.md into <path>/SKILL.md;
//   3. fills {{BOT_ID}}, {{BOT_TITLE}}, {{ENGINE}} and {{BOT}} in every copied .md and .json file; a placeholder left
//      over is a bug and exits 2. A bot folder is meant to be committed, so no absolute machine path is written (S-16):
//      {{BOT}} is `.` (every file sits in the bot folder) and {{ENGINE}} is the engine's path relative to the bot
//      folder, or `$CM_ENGINE` when that relative path would still name the home folder;
//   4. calls `cm init` (empty lock draft, interview bank, empty sources/) and exits with its code.
// <id> must match ^[a-z][a-z0-9_.-]{0,63}$.
//
// Exit codes: 0 scaffolded; 2 usage error, an existing folder, or a failed init.
import './lib/crash.mjs';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative, sep, isAbsolute, basename } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs, helpText } from './lib/bot.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const fail = (m) => { process.stderr.write(`cm new-bot: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--help'], values: ['--dir', '--name', '--languages', '--owner-role'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
const [id, ...extra] = args.rest;
if (!id) fail('usage: cm new-bot <id> --dir <path>');
if (extra.length) fail(`unexpected argument ${extra[0]}`);
if (!/^[a-z][a-z0-9_.-]{0,63}$/.test(id)) fail(`bot id "${id}" must match ^[a-z][a-z0-9_.-]{0,63}$`);
if (!args.values['--dir']) fail('--dir <path> is required');
const dir = resolve(args.values['--dir']);
if (existsSync(dir)) fail(`${dir} exists; new-bot never writes into an existing folder`);

const title = args.values['--name'] ?? id;
const relEngine = relative(dir, ROOT).split(sep).join('/') || '.';
const home = basename(homedir());
const engine = isAbsolute(relEngine) || (home && relEngine.split('/').includes(home)) ? '$CM_ENGINE' : relEngine;
const fill = (text) => text.replaceAll('{{BOT_ID}}', id).replaceAll('{{BOT_TITLE}}', title).replaceAll('{{ENGINE}}', engine).replaceAll('{{BOT}}', '.');
const SCAFFOLD = join(ROOT, 'skill-scaffold');
const files = [];
const walk = (d) => {
  for (const name of readdirSync(d).sort()) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (!(d === SCAFFOLD && name === 'README.md') && !name.startsWith('.')) files.push(relative(SCAFFOLD, p));
  }
};
walk(SCAFFOLD);
const out = new Map([['SKILL.md', fill(readFileSync(join(ROOT, 'skill-template.md'), 'utf8'))]]);
for (const rel of files) out.set(rel, fill(readFileSync(join(SCAFFOLD, rel), 'utf8')));
for (const [rel, text] of out) {
  const left = /\{\{[A-Z_]+\}\}/.exec(text);
  if (left) fail(`placeholder ${left[0]} left in ${rel}`);
}
for (const [rel, text] of out) {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), text);
}
const init = spawnSync(process.execPath, [join(ROOT, 'scripts', 'init.mjs'), '--bot', dir, '--id', id, '--name', title,
  ...(args.values['--languages'] ? ['--languages', args.values['--languages']] : []),
  ...(args.values['--owner-role'] ? ['--owner-role', args.values['--owner-role']] : [])], { encoding: 'utf8' });
if (init.status !== 0) { process.stderr.write(init.stderr); process.exit(2); }
process.stdout.write(`scaffolded ${id} in ${dir} (${out.size} files)\n${init.stdout}`);
process.exit(0);
