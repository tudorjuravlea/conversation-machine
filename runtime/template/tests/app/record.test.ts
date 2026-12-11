// record.test.ts — live transcript recording (S-02 of FINAL-STRANGER-EVAL). With CM_RECORD_DIR set, the running app writes
// each session's transcript to <dir>/<session id>.json after every turn: the replay contract (transcript.schema.json),
// origin "recorded-live", the app manifest hash of the build that ran, scrubbed like the in-memory one. Unset: nothing
// is written. The model here is the offline model; no live call is made.
import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { POST } from '@/app/api/chat/route';
import { offlineModel } from '@/lib/offline-model';
import { recordSink } from '@/lib/record';
import { testDeps, session, userMsg, sseChunks, lock, lang } from './helpers';

const post = (body: unknown) => POST(new Request('http://local.test/api/chat', { method: 'POST', body: JSON.stringify(body) }));
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

describe('CM_RECORD_DIR', () => {
  it('writes the session transcript, recorded-live, with the app manifest hash, after each turn', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cm-record-'));
    dirs.push(dir);
    const deps = testDeps({ model: offlineModel(), origin: 'recorded-live', record: recordSink(dir) });
    const s = session(deps, 'session-record-1');
    expect(existsSync(join(dir, 'session-record-1.json'))).toBe(true);
    const trig = lock.escalation.triggers.find((t: { recogniser?: unknown; action: string }) => t.recogniser && t.action !== 'offer-handoff');
    await sseChunks(await post({ sessionId: s.id, messages: [s.message, userMsg('u1', trig.recogniser.corpus.must_match[lang][0])] }));
    const t = JSON.parse(readFileSync(join(dir, 'session-record-1.json'), 'utf8'));
    expect(t.origin).toBe('recorded-live');
    expect(t.app.manifestHash).toBe(deps.bot.manifestHash);
    expect(t.lockHash).toBe(deps.bot.lockHash);
    expect(t.scenario).toBeUndefined();
    expect(t).toEqual(JSON.parse(JSON.stringify(s.store.transcript)));
    expect(t.turns.length).toBe(3);
    expect(readdirSync(dir)).toEqual(['session-record-1.json']);
  });

  it('refuses a session id that is not a safe file name, and writes nothing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cm-record-'));
    dirs.push(dir);
    const sink = recordSink(dir);
    expect(() => sink({ id: '../escape' } as never)).toThrow();
    expect(readdirSync(dir)).toEqual([]);
  });

  it('without a sink nothing is written', async () => {
    const deps = testDeps({ model: offlineModel() });
    expect(deps.record).toBeUndefined();
  });
});
