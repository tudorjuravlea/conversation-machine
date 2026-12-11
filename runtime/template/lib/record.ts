// record.ts — the live transcript sink (S-02). With CM_RECORD_DIR set, server-deps.ts passes recordSink(dir) as
// deps.record, and lib/transcript.ts calls it after every turn it appends: the session's whole transcript is written to
// <dir>/<session id>.json (replaced each time, through a temp file and a rename, so a reader never sees half a file).
// The transcript is the one the gates read (transcript.schema.json): origin "recorded-live", the lock hash and the app
// manifest hash of the build that ran, every user value already scrubbed to its placeholder. Nothing else is written.
// Unset, the app records nothing. Recording is a server setting; no request can turn it on.
import { mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import type { Transcript } from './transcript';

const SAFE = /^[A-Za-z0-9_-]{1,128}$/;

export function recordSink(dir: string): (t: Transcript) => void {
  return (t: Transcript) => {
    if (!SAFE.test(String(t.id))) throw new Error('record: the session id is not a safe file name');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${t.id}.json`);
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(t, null, 2)}\n`);
    renameSync(tmp, file);
  };
}
