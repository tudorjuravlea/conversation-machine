// bot.mjs — argument parsing and bot-folder access shared by the CLIs.
//
// parseArgs(argv, { flags, values }) -> { flags: Set, values: {}, rest: [] }; an unknown flag throws.
// botPaths(values) -> { dir, lockPath, shaPath } from --bot <dir> or --lock <path>; null when neither.
// helpText(url) -> the leading // comment block of a script (printed by --help).
import { readFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';

export function parseArgs(argv, { flags = [], values = [] } = {}) {
  const out = { flags: new Set(), values: {}, rest: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (flags.includes(a)) out.flags.add(a);
    else if (values.includes(a)) {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
      out.values[a] = argv[++i];
    } else if (a.startsWith('--')) throw new Error(`unknown flag ${a}`);
    else out.rest.push(a);
  }
  return out;
}

export function botPaths(values) {
  if (values['--bot']) {
    const dir = resolve(values['--bot']);
    return { dir, lockPath: join(dir, 'conversation-lock.json'), shaPath: join(dir, 'conversation-lock.sha256') };
  }
  if (values['--lock']) {
    const lockPath = resolve(values['--lock']);
    const dir = dirname(lockPath);
    return { dir, lockPath, shaPath: join(dir, 'conversation-lock.sha256') };
  }
  return null;
}

export function helpText(url) {
  const lines = readFileSync(url, 'utf8').split('\n');
  const out = [];
  for (const l of lines.slice(lines[0].startsWith('#!') ? 1 : 0)) {
    if (!l.startsWith('//')) break;
    out.push(l.replace(/^\/\/ ?/, ''));
  }
  return out.join('\n') + '\n';
}
