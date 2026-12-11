// crash.mjs — imported first by every gate script, so an uncaught error can never pass for a finding
// (SPEC 9.2, CONTRACT.md "Exit codes"; M1-EVAL E1-03).
//
// Node exits 1 on an uncaught exception, which a caller cannot tell from "finding". This handler prints
// the error to stderr, then exactly one `RESULT: ERROR — ... (exit 2: setup or usage error)` line to stdout,
// and exits 2.
import { EXIT_MEANING } from './exit.mjs';

function die(err) {
  const msg = String(err?.stack ?? err).split('\n').slice(0, 4).join('\n');
  process.stderr.write(`cm: internal error: ${msg}\n`);
  process.stdout.write(`RESULT: ERROR — 0 error(s), 0 warning(s), 0 skipped (exit 2: ${EXIT_MEANING[2]})\n`);
  process.exit(2);
}

process.on('uncaughtException', die);
process.on('unhandledRejection', die);
