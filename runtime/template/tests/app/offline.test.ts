// offline.test.ts — with no model configured (CM_MODEL unset: the offline model), a free question gets an approved
// line, never silence (S-03 of FINAL-STRANGER-EVAL; FAQ "turns that need the model fall back"). The line is the lock's
// `repair.fallback` followed by the repair ladder's first no-match question (a next move, CM-TURN-003); both are written
// to the transcript with their content keys, and no error chunk reaches the client.
import { describe, it, expect } from 'vitest';
import { POST } from '@/app/api/chat/route';
import { offlineModel } from '@/lib/offline-model';
import { say } from '@/lib/bot';
import { testDeps, session, userMsg, sseChunks, lock, lang } from './helpers';

const post = (body: unknown) => POST(new Request('http://local.test/api/chat', { method: 'POST', body: JSON.stringify(body) }));

describe('offline model', () => {
  // An open question (toolChoice auto: the offline model returns an empty turn) and a facts question (a forced
  // facts_lookup: the offline model violates the tool choice, a turn_error).
  it.each(['What can you tell me about this place?', 'How much is a day pass?'])('%s gets the approved fallback line, not silence', async (question) => {
    const deps = testDeps({ model: offlineModel() });
    const s = session(deps);
    const chunks = await sseChunks(await post({ sessionId: s.id, messages: [s.message, userMsg('u1', question)] }));
    expect(chunks.filter((c) => c.type === 'error')).toEqual([]);
    const shown = chunks.filter((c) => c.type === 'text-delta').map((c) => c.delta).join('');
    const fallback = say(deps.bot, lock.repair.fallback, lang);
    expect(fallback.length).toBeGreaterThan(0);
    expect(shown).toContain(fallback);
    const turn = s.store.transcript!.turns.at(-1)!;
    expect(turn).toMatchObject({ role: 'assistant' });
    expect(turn.contentKeys).toEqual([lock.repair.fallback, lock.repair.ladders[0].no_match[0]]);
    expect(turn.text).toContain(fallback);
  });
});
