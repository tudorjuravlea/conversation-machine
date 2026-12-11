// instrumentation.ts — runs once when the server starts (Next.js): the boot-time configuration check
// (lib/config-check.ts). One log line, names only, never a value: `config-invalid` with the missing settings (the app
// then fails closed: lib/server-deps.ts `unavailable`), or `config-ok`; and `record-off` when CM_RECORD_DIR is set in
// production without CM_RECORD_IN_PRODUCTION=1. Per-answer ratings (D-317): `ratings-invalid` with the CM_RATINGS_* names
// that are set but unusable (that channel stays off; the app still serves).
import { configProblems, recordDirOf, ratingsProblems } from './lib/config-check';

export function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const problems = configProblems(process.env);
  if (problems.length) console.error(JSON.stringify({ cm: { event: 'config-invalid', name: problems.join(',') } }));
  else console.info(JSON.stringify({ cm: { event: 'config-ok', name: process.env.CM_MODEL?.trim() === 'offline' || !process.env.CM_MODEL ? 'offline' : 'model' } }));
  if (process.env.CM_RECORD_DIR && !recordDirOf(process.env)) console.warn(JSON.stringify({ cm: { event: 'record-off', name: 'CM_RECORD_IN_PRODUCTION' } }));
  const ratings = ratingsProblems(process.env);
  if (ratings.length) console.warn(JSON.stringify({ cm: { event: 'ratings-invalid', name: ratings.join(',') } }));
}
