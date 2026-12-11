// init.mjs — `cm init`: an empty lock draft, the interview question bank and an empty sources/ (SPEC 7, 20).
//
// Usage:
//   cm init --bot <dir> [--id <id>] [--name <display name>] [--languages en,es] [--owner-role <role>]
// Writes, refusing to overwrite any of them:
//   conversation-lock.json   an empty draft (meta.status "draft", every section empty; scripts/lib/interview-bank.mjs).
//                            It is not frozen and has no conversation-lock.sha256, so lint, derive, generate and
//                            replay refuse it (exit 2: no lock, no generation) until it is filled and `cm freeze` runs.
//   capture/interview.json   the SPEC 7.4 question bank from references/interview.md, every answer empty.
//   sources/SOURCES.json     { "sources": [] }
// --id defaults to the folder name and must match ^[a-z][a-z0-9_.-]{0,63}$. --languages defaults to en.
// The dates are today's (UTC): init is not a gate and its output is a draft the agent edits.
//
// Exit codes: 0 written; 2 usage error or a file that already exists (nothing is written).
import './lib/crash.mjs';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { parseArgs, helpText } from './lib/bot.mjs';
import { loadBank, emptyInterview, emptyLock } from './lib/interview-bank.mjs';

const fail = (m) => { process.stderr.write(`cm init: ${m}\n`); process.exit(2); };
let args;
try { args = parseArgs(process.argv.slice(2), { flags: ['--help', '--json'], values: ['--bot', '--id', '--name', '--languages', '--owner-role'] }); } catch (e) { fail(e.message); }
if (args.flags.has('--help')) { process.stdout.write(helpText(new URL(import.meta.url))); process.exit(0); }
if (!args.values['--bot']) fail('--bot <dir> is required');
const dir = resolve(args.values['--bot']);
const id = args.values['--id'] ?? basename(dir);
if (!/^[a-z][a-z0-9_.-]{0,63}$/.test(id)) fail(`bot id "${id}" must match ^[a-z][a-z0-9_.-]{0,63}$ (pass --id)`);
const languages = (args.values['--languages'] ?? 'en').split(',').map((s) => s.trim()).filter(Boolean);
if (!languages.length || languages.some((l) => !/^[a-z]{2,3}$/.test(l))) fail('--languages takes primary subtags, for example en,es');

const targets = ['conversation-lock.json', 'capture/interview.json', 'sources/SOURCES.json'];
const existing = targets.filter((t) => existsSync(join(dir, t)));
if (existing.length) fail(`refusing to overwrite: ${existing.join(', ')} already exists in ${dir}`);

const date = new Date().toISOString().slice(0, 10);
const lock = emptyLock({ id, name: args.values['--name'] ?? id, languages, date, ownerRole: args.values['--owner-role'] ?? 'Owner' });
mkdirSync(join(dir, 'capture'), { recursive: true });
mkdirSync(join(dir, 'sources'), { recursive: true });
writeFileSync(join(dir, 'conversation-lock.json'), `${JSON.stringify(lock, null, 2)}\n`);
writeFileSync(join(dir, 'capture', 'interview.json'), `${JSON.stringify(emptyInterview(loadBank()), null, 2)}\n`);
writeFileSync(join(dir, 'sources', 'SOURCES.json'), `${JSON.stringify({ sources: [] }, null, 2)}\n`);
const msg = `initialised ${id}: conversation-lock.json (draft, empty), capture/interview.json (26 questions), sources/SOURCES.json`;
process.stdout.write(args.flags.has('--json') ? `${JSON.stringify({ type: 'summary', verb: 'init', bot: id, files: targets, exit: 0 })}\n` : `${msg}\nnext: cm capture --bot ${dir} --from <kind>:<path>\n`);
process.exit(0);
