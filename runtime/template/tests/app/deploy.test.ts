// deploy.test.ts — what a public deployment adds to the app (docs/components/deploy.md): cost and abuse limits, the
// boot-time configuration check, the health endpoint, the security headers and the hosting files. No test touches the
// network or a provider: limited turns never build the agent, and the model is a stub or the offline model.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { POST } from '@/app/api/chat/route';
import { POST as gesturePost } from '@/app/api/gesture/route';
import { GET as health } from '@/app/api/health/route';
import { limitsFromEnv, limiter, clientIp, DEFAULT_LIMITS, LIMIT_KEY, MAX_KEYS, limitText as causeLine, LIMIT_KEYS } from '@/lib/limits';
import { readCapped } from '@/lib/request';
import { mintSessionId, mintedStart } from '@/lib/session-id';
import { offlineModel } from '@/lib/offline-model';
import { isLimitError, limitLabel } from '@/components/thread/Thread';
import { configProblems, recordDirOf, REQUIRED_ENV } from '@/lib/config-check';
import { modelOf } from '@/lib/server-deps';
import { errorCode } from '@/lib/errors';
import { agentSettings } from '@/agent/agent';
import { memoryAdapter } from '@/agent/data';
import nextConfig, { contentSecurityPolicy, securityHeaders } from '@/next.config.mjs';
import { testDeps, session, userMsg, sseChunks, lock, lang } from './helpers';

const here = join(import.meta.dirname, '..', '..');
const noAgent = () => { throw new Error('a limited turn must not build the agent'); };
const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request('http://local.test/api/chat', { method: 'POST', body: JSON.stringify(body), headers: { 'x-real-ip': '203.0.113.7', ...headers } }));
const lineOf = (key: string) => lock.approved_content.find((c: { key: string }) => c.key === key)?.text?.[lang] as string | undefined;
const limitText = lineOf(LIMIT_KEY);
const causeKeys = Object.values(LIMIT_KEYS);

/** The limit answer: the lock's approved line for the cause (D-309), else its general limit line, else the error code the
 *  view shows as its error label. */
function expectLimitAnswer(chunks: Record<string, unknown>[], code: string) {
  const want = lineOf(LIMIT_KEYS[code as keyof typeof LIMIT_KEYS]) || limitText;
  if (want) {
    expect(chunks.filter((c) => c.type === 'text-delta').map((c) => c.delta).join('')).toBe(want);
    expect(chunks.some((c) => c.type === 'error')).toBe(false);
  } else {
    expect(chunks.filter((c) => c.type === 'error').map((c) => c.errorText)).toEqual([code]);
  }
}

describe('limits from the environment', () => {
  it('has safe defaults and reads positive integers only', () => {
    expect(limitsFromEnv({})).toEqual(DEFAULT_LIMITS);
    const l = limitsFromEnv({ CM_RATE_PER_MIN: '3', CM_SESSION_TURN_CAP: '4', CM_DAILY_TURN_CAP: '5', CM_MAX_OUTPUT_TOKENS: '100', CM_MAX_USER_CHARS: '50', CM_MAX_BODY_BYTES: '2048', CM_MAX_SESSIONS: '7', CM_CLIENT_IP_HEADER: 'CF-Connecting-IP' });
    expect(l).toEqual({ ratePerMin: 3, sessionTurnCap: 4, dailyTurnCap: 5, maxOutputTokens: 100, maxUserChars: 50, maxBodyBytes: 2048, maxSessions: 7, ipHeader: 'cf-connecting-ip' });
    for (const bad of ['0', '-1', 'ten', '1.5', '']) expect(limitsFromEnv({ CM_RATE_PER_MIN: bad }).ratePerMin).toBe(DEFAULT_LIMITS.ratePerMin);
    expect(DEFAULT_LIMITS.ratePerMin).toBeGreaterThan(0);
    expect(DEFAULT_LIMITS.dailyTurnCap).toBeGreaterThan(0);
    expect(DEFAULT_LIMITS.maxOutputTokens).toBeGreaterThan(0);
  });

  it('takes the client address from the one trusted header only, and never keeps it raw (E6-04)', () => {
    expect(clientIp(new Headers({ 'x-real-ip': '198.51.100.1', 'x-forwarded-for': '1.1.1.1, 198.51.100.9' }), 'x-real-ip')).toBe('198.51.100.1');
    // No fallback to another header: a client that omits the trusted header shares the key "unknown" (more limiting).
    expect(clientIp(new Headers({ 'x-forwarded-for': 'spoofed, 198.51.100.9' }), 'x-real-ip')).toBe('unknown');
    expect(clientIp(new Headers({ 'x-forwarded-for': 'spoofed, 198.51.100.9', 'x-real-ip': '198.51.100.1' }), 'x-forwarded-for')).toBe('198.51.100.9');
    expect(clientIp(new Headers({}), 'x-real-ip')).toBe('unknown');
    const lim = limiter(DEFAULT_LIMITS);
    const k = lim.clientKey(new Headers({ 'x-real-ip': '198.51.100.1' }));
    expect(k).not.toContain('198.51.100.1');
    expect(k).toBe(lim.clientKey(new Headers({ 'x-real-ip': '198.51.100.1' })));
    expect(k).not.toBe(lim.clientKey(new Headers({ 'x-real-ip': '198.51.100.2' })));
    expect(k).not.toBe(limiter(DEFAULT_LIMITS).clientKey(new Headers({ 'x-real-ip': '198.51.100.1' })), 'a per-process salt');
  });

  it('a sliding window: the limit line past the rate, a 429 past twice the rate, and room again after a minute', () => {
    const lim = limiter({ ...DEFAULT_LIMITS, ratePerMin: 2 });
    const t0 = Date.parse('2026-12-02T10:00:00Z');
    const at = (ms: number) => lim.chat({ key: 'k', userTurns: 0, now: t0 + ms });
    expect(at(0)).toBeNull();
    expect(at(1000)).toBeNull();
    expect(at(2000)).toMatchObject({ code: 'rate_limited', status: 200 });
    expect(at(3000)).toMatchObject({ code: 'rate_limited', status: 200 });
    expect(at(4000)).toMatchObject({ code: 'rate_limited', status: 429 });
    expect(at(4000)!.retryAfter).toBeGreaterThan(0);
    expect(at(70_000)).toBeNull();
    expect(lim.chat({ key: 'other', userTurns: 0, now: t0 + 4000 })).toBeNull();
  });

  it('a session cap, and a daily cap spent by model turns only that resets on the next UTC day', () => {
    const lim = limiter({ ...DEFAULT_LIMITS, ratePerMin: 1000, sessionTurnCap: 3, dailyTurnCap: 2 });
    const now = Date.parse('2026-12-02T23:59:00Z');
    expect(lim.chat({ key: 'a', userTurns: 3, now })).toMatchObject({ code: 'session_cap', status: 200 });
    for (let k = 0; k < 5; k++) expect(lim.chat({ key: `k${k}`, userTurns: 0, now })).toBeNull();
    expect(lim.dailyFull(now)).toBe(false);
    lim.spendDaily(now);
    lim.spendDaily(now);
    expect(lim.dailyFull(now)).toBe(true);
    expect(lim.dailyFull(now + 120_000)).toBe(false);
  });

  it('E6-04: rotating client keys cannot grow the rate window without bound', () => {
    const lim = limiter({ ...DEFAULT_LIMITS, ratePerMin: 1 });
    const now = Date.parse('2026-12-02T10:00:00Z');
    for (let k = 0; k < MAX_KEYS + 500; k++) lim.chat({ key: `rot${k}`, userTurns: 0, now });
    expect(lim.trackedKeys()).toBeLessThanOrEqual(MAX_KEYS);
  });
});

describe('E6-03: the body is read as a stream and the read stops at the cap', () => {
  it('a chunked body with no Content-Length is refused after at most one chunk past the cap', async () => {
    let pulled = 0;
    const chunk = new Uint8Array(16 * 1024).fill(120);
    const body = new ReadableStream<Uint8Array>({ pull(c) { pulled += chunk.byteLength; if (pulled > 300 * 1024 * 1024) c.close(); else c.enqueue(chunk); } });
    const req = new Request('http://local.test/api/chat', { method: 'POST', body, duplex: 'half' } as RequestInit);
    expect(req.headers.get('content-length')).toBeNull();
    expect(await readCapped(req, 64 * 1024)).toBeNull();
    expect(pulled).toBeLessThan(64 * 1024 + 4 * chunk.byteLength);
  });

  it('a body within the cap is read whole', async () => {
    const req = new Request('http://local.test/api/chat', { method: 'POST', body: '{"a":"é"}' });
    expect(await readCapped(req, 64)).toBe('{"a":"é"}');
    expect(await readCapped(new Request('http://local.test/api/chat', { method: 'POST', body: 'x'.repeat(65) }), 64)).toBeNull();
  });
});

describe('E6-02: made-up ids never create or evict a session', () => {
  it('peek never inserts; 60 made-up ids leave a live session of a 50-session store answering', async () => {
    const deps = testDeps({ createAgent: noAgent, adapter: memoryAdapter({}, { maxSessions: 50 }), limits: limiter({ ...DEFAULT_LIMITS, ratePerMin: 1000 }) });
    const victim = session(deps, 'victim-session');
    for (let k = 0; k < 60; k++) {
      const res = await post({ sessionId: `attacker${String(k).padStart(4, '0')}`, messages: [userMsg('u', 'hi')] });
      expect(res.status).toBe(403);
    }
    expect(deps.adapter.peek('attacker0000')).toBeUndefined();
    const trig = lock.escalation.triggers.find((t: { recogniser?: unknown; action: string }) => t.recogniser && t.action !== 'offer-handoff');
    const res = await post({ sessionId: victim.id, messages: [victim.message, userMsg('v1', trig.recogniser.corpus.must_match[lang][0])] });
    expect(res.status).toBe(200);
    expect(victim.store.transcript!.turns.length).toBeGreaterThan(1);
  });

  it('a minted id is stored only with its first accepted turn; a forged, stale or refused first request stores nothing', async () => {
    const deps = testDeps({ createAgent: noAgent, limits: limiter({ ...DEFAULT_LIMITS, ratePerMin: 1000, maxUserChars: 200 }) });
    const now = Date.now();
    const id = mintSessionId(deps.secrets.token, now);
    expect(mintedStart(deps.secrets.token, id, now)).not.toBeNull();
    expect(mintedStart('another secret', id, now)).toBeNull();
    expect(mintedStart(deps.secrets.token, id.slice(0, -1) + (id.endsWith('A') ? 'B' : 'A'), now)).toBeNull();
    expect(mintedStart(deps.secrets.token, mintSessionId(deps.secrets.token, now - 25 * 3600_000), now)).toBeNull();
    expect((await post({ sessionId: id.slice(0, -1) + (id.endsWith('A') ? 'B' : 'A'), messages: [userMsg('u', 'hi')] })).status).toBe(403);
    // Refused first requests: nothing stored.
    await sseChunks(await post({ sessionId: id, messages: 'nope' }));
    await sseChunks(await post({ sessionId: id, messages: [userMsg('long', 'x'.repeat(201))] }));
    expect(deps.adapter.peek(id)).toBeUndefined();
    // An accepted first turn stores the session with turn 0 and the turn.
    const trig = lock.escalation.triggers.find((t: { recogniser?: unknown; action: string }) => t.recogniser && t.action !== 'offer-handoff');
    const res = await post({ sessionId: id, messages: [userMsg('u1', trig.recogniser.corpus.must_match[lang][0])] });
    expect(res.status).toBe(200);
    await sseChunks(res);
    const stored = deps.adapter.peek(id)!;
    expect(stored.started).toBe(true);
    expect(stored.transcript!.turns[0].role).toBe('assistant');
    expect(stored.transcript!.turns.some((t) => t.role === 'user')).toBe(true);
  });

  it('a rate-limited first request of a minted id stores nothing', async () => {
    const deps = testDeps({ createAgent: noAgent, limits: limiter({ ...DEFAULT_LIMITS, ratePerMin: 1 }) });
    const a = mintSessionId(deps.secrets.token, Date.now());
    const b = mintSessionId(deps.secrets.token, Date.now());
    await sseChunks(await post({ sessionId: a, messages: 'nope' }));
    await sseChunks(await post({ sessionId: b, messages: [userMsg('u1', 'hello')] }));
    expect(deps.adapter.peek(a)).toBeUndefined();
    expect(deps.adapter.peek(b)).toBeUndefined();
  });

  it('the gesture route never creates a session', async () => {
    const deps = testDeps({ createAgent: noAgent });
    const r = await gesturePost(new Request('http://local.test/api/gesture', { method: 'POST', body: JSON.stringify({ sessionId: 'made-up-gesture-id', token: 't', instanceId: 'c-1-1', action: 'select', payload: {} }) }));
    expect(r.status).toBe(403);
    expect(deps.adapter.peek('made-up-gesture-id')).toBeUndefined();
  });
});

describe('E6-20: the view shows a limit as its limit label, never a retryable error', () => {
  it('names the limit codes and a bare 429', () => {
    for (const c of ['rate_limited', 'session_cap', 'daily_cap', 'too many requests']) expect(isLimitError(c)).toBe(true);
    for (const c of ['turn_error', 'history_invalid', '', undefined]) expect(isLimitError(c)).toBe(false);
  });
});

describe('D-309: each limit cause may have its own approved line', () => {
  it('server and view pick the cause line, falling back to limit.reached', () => {
    const own = testDeps().bot;
    // This bot without cause lines of its own (a bot may approve them: then the variants below replace them).
    const bot = { ...own, lock: { ...own.lock, approved_content: own.lock.approved_content.filter((c: { key: string }) => !causeKeys.includes(c.key)) } };
    const general = causeLine(bot, lang, 'rate_limited');
    expect(general).toBe(causeLine(bot, lang, 'daily_cap')); // no cause lines: the general one
    const content = (key: string, text: string) => ({ key, kind: 'fallback', placement: { where: 'on_demand' }, provenance: { class: 'owner', decided: '2026-12-02' }, text: { [lang]: text } });
    const withLines = { ...bot, lock: { ...bot.lock, approved_content: [...bot.lock.approved_content, content('limit.rate', 'Too fast.'), content('limit.model', 'No credits.')] } };
    expect(causeLine(withLines, lang, 'rate_limited')).toBe('Too fast.');
    expect(causeLine(withLines, lang, 'model_limit')).toBe('No credits.');
    expect(causeLine(withLines, lang, 'session_cap')).toBe(general);
    const labels = { limited: 'General.', limitedBy: { rate_limited: 'Too fast.', model_limit: 'No credits.' } };
    expect(limitLabel(labels, 'too many requests')).toBe('Too fast.');
    expect(limitLabel(labels, 'model_limit')).toBe('No credits.');
    expect(limitLabel(labels, 'daily_cap')).toBe('General.');
  });
});

describe('the in-memory session store is bounded', () => {
  it('keeps at most maxSessions, dropping the least recently used', () => {
    const a = memoryAdapter({}, { maxSessions: 2 });
    a.session('s1').started = true;
    a.session('s2').started = true;
    a.session('s1');
    a.session('s3');
    expect(a.session('s1').started).toBe(true);
    expect(a.session('s2').started).toBe(false);
  });
});

describe('/api/chat under limits', () => {
  it('past the rate: the limit answer, no model call, nothing written; hammering gets 429', async () => {
    const deps = testDeps({ createAgent: noAgent, limits: limiter({ ...DEFAULT_LIMITS, ratePerMin: 1 }) });
    const s = session(deps);
    const before = s.store.transcript!.turns.length;
    // The first request is within the rate (a greeting-free message that may route anywhere): send a known canned one.
    const trig = lock.escalation.triggers.find((t: { recogniser?: unknown; action: string }) => t.recogniser && t.action !== 'offer-handoff');
    await sseChunks(await post({ sessionId: s.id, messages: [s.message, userMsg('u1', trig.recogniser.corpus.must_match[lang][0])] }));
    const mid = s.store.transcript!.turns.length;
    expect(mid).toBeGreaterThan(before);
    const res = await post({ sessionId: s.id, messages: [s.message, userMsg('u2', 'hello again')] });
    expect(res.status).toBe(200);
    expectLimitAnswer(await sseChunks(res), 'rate_limited');
    expect(s.store.transcript!.turns.length).toBe(mid);
    const hammer = await post({ sessionId: s.id, messages: [s.message, userMsg('u3', 'and again')] });
    expect(hammer.status).toBe(429);
    expect(Number(hammer.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(s.store.transcript!.turns.length).toBe(mid);
  });

  it('the session cap answers with the limit line and writes nothing', async () => {
    const deps = testDeps({ createAgent: noAgent, limits: limiter({ ...DEFAULT_LIMITS, sessionTurnCap: 1 }) });
    const s = session(deps);
    const trig = lock.escalation.triggers.find((t: { recogniser?: unknown; action: string }) => t.recogniser && t.action !== 'offer-handoff');
    await sseChunks(await post({ sessionId: s.id, messages: [s.message, userMsg('u1', trig.recogniser.corpus.must_match[lang][0])] }));
    const n = s.store.transcript!.turns.length;
    const res = await post({ sessionId: s.id, messages: [s.message, userMsg('u2', 'one more')] });
    expectLimitAnswer(await sseChunks(res), 'session_cap');
    expect(s.store.transcript!.turns.length).toBe(n);
  });

  it('the daily cap answers with the limit line for every session once model turns spent it', async () => {
    const deps = testDeps({ model: offlineModel(), limits: limiter({ ...DEFAULT_LIMITS, dailyTurnCap: 1 }) });
    const a = session(deps, 'session-daily-a');
    const b = session(deps, 'session-daily-b');
    await sseChunks(await post({ sessionId: a.id, messages: [a.message, userMsg('u1', 'hello')] }, { 'x-real-ip': '203.0.113.1' }));
    expect(deps.limits!.dailyFull()).toBe(true);
    const res = await post({ sessionId: b.id, messages: [b.message, userMsg('u1', 'hello')] }, { 'x-real-ip': '203.0.113.2' });
    expectLimitAnswer(await sseChunks(res), 'daily_cap');
    expect(b.store.transcript!.turns.length).toBe(1);
  });

  it('E6-05: malformed, empty, too long and canned requests never spend the daily cap', async () => {
    const deps = testDeps({ createAgent: noAgent, limits: limiter({ ...DEFAULT_LIMITS, ratePerMin: 1000, dailyTurnCap: 1, maxUserChars: 200 }) });
    const s = session(deps);
    for (let k = 0; k < 5; k++) await sseChunks(await post({ sessionId: s.id, messages: 'nope' }));
    await sseChunks(await post({ sessionId: s.id, messages: [s.message, userMsg('long', 'x'.repeat(201))] }));
    await sseChunks(await post({ sessionId: s.id, messages: [s.message, { id: 'bad', role: 'user', parts: [{ type: 'dynamic-tool', toolName: 'x' }] }] }));
    const trig = lock.escalation.triggers.find((t: { recogniser?: unknown; action: string }) => t.recogniser && t.action !== 'offer-handoff');
    await sseChunks(await post({ sessionId: s.id, messages: [s.message, userMsg('canned', trig.recogniser.corpus.must_match[lang][0])] }));
    expect(deps.limits!.dailyFull()).toBe(false);
  });

  it('E6-22: the user text cap counts characters (code points), so an emoji counts once', async () => {
    const deps = testDeps({ model: offlineModel(), limits: limiter({ ...DEFAULT_LIMITS, ratePerMin: 1000, maxUserChars: 10, maxBodyBytes: 4096 }) });
    const s = session(deps);
    const ten = '\u{1F600}'.repeat(10);
    expect(ten.length).toBe(20);
    const ok = await sseChunks(await post({ sessionId: s.id, messages: [s.message, userMsg('e1', ten)] }));
    expect(ok.filter((c) => c.type === 'error').map((c) => c.errorText)).not.toContain('message_too_long');
    const over = await sseChunks(await post({ sessionId: s.id, messages: [s.message, userMsg('e2', '\u{1F600}'.repeat(11))] }));
    expect(over.filter((c) => c.type === 'error').map((c) => c.errorText)).toEqual(['message_too_long']);
  });

  it('the user text and body limits come from the configuration', async () => {
    const deps = testDeps({ createAgent: noAgent, limits: limiter({ ...DEFAULT_LIMITS, maxUserChars: 10, maxBodyBytes: 4096 }) });
    const s = session(deps);
    const chunks = await sseChunks(await post({ sessionId: s.id, messages: [s.message, userMsg('u1', 'x'.repeat(11))] }));
    expect(chunks.filter((c) => c.type === 'error').map((c) => c.errorText)).toEqual(['message_too_long']);
    expect((await post({ sessionId: s.id, messages: [s.message, userMsg('u2', 'y'.repeat(5000))] })).status).toBe(413);
    expect(s.store.transcript!.turns.length).toBe(1);
  });

  it('the gesture route is rate limited with a 429', async () => {
    const deps = testDeps({ createAgent: noAgent, limits: limiter({ ...DEFAULT_LIMITS, ratePerMin: 1 }) });
    const s = session(deps);
    const g = (n: number) => gesturePost(new Request('http://local.test/api/gesture', { method: 'POST', headers: { 'x-real-ip': '203.0.113.9' }, body: JSON.stringify({ sessionId: s.id, token: `t${n}`, instanceId: 'c-1-1', action: 'select', payload: {} }) }));
    expect((await g(1)).status).not.toBe(429);
    const r = await g(2);
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ ok: false, code: 'rate_limited', continue: false });
  });

  it('every model call is capped at maxOutputTokens', () => {
    const deps = testDeps({ limits: limiter({ ...DEFAULT_LIMITS, maxOutputTokens: 123 }) });
    const s = session(deps);
    const turn = { index: 1, at: '2026-03-07T10:00:01Z', lang, state: s.store.ctx.state, calls: [], components: [], parts: new Map(), committed: new Set(), step: 0, steps: [], texts: [], guard: [], contentKeys: [], forced: null, forcedShown: false, usedFallback: false, errors: [] };
    const settings = agentSettings({ deps, turn: turn as never, tools: {}, state: s.store.ctx.state, recognised: [], nodeTurn: false });
    expect(settings.maxOutputTokens).toBe(123);
    expect(typeof settings.onError).toBe('function'); // replaces the SDK's console dump of the provider error
  });
});

describe('boot-time configuration', () => {
  const good = { NODE_ENV: 'production', CM_TOKEN_SECRET: 't'.repeat(40), CM_APPROVAL_SECRET: 'a'.repeat(40), CM_MODEL: 'provider/model', AI_GATEWAY_API_KEY: 'gw-test-value' };

  it('production needs the secrets, the model and the provider key, named, never their values', () => {
    expect(configProblems(good)).toEqual([]);
    expect(configProblems({ NODE_ENV: 'production' })).toEqual([...REQUIRED_ENV]);
    expect(configProblems({ ...good, AI_GATEWAY_API_KEY: '' })).toEqual(['AI_GATEWAY_API_KEY']);
    expect(configProblems({ ...good, CM_MODEL: 'offline', AI_GATEWAY_API_KEY: '' })).toEqual([]);
    const short = configProblems({ ...good, CM_TOKEN_SECRET: 'too-short' });
    expect(short).toEqual(['CM_TOKEN_SECRET']);
    expect(JSON.stringify(short)).not.toContain('too-short');
    expect(configProblems({ NODE_ENV: 'development' })).toEqual([]);
    expect(configProblems({ NODE_ENV: 'test' })).toEqual([]);
  });

  it('an OpenAI-compatible endpoint needs its own key and https, not the gateway key', () => {
    const compat = { ...good, AI_GATEWAY_API_KEY: '', CM_MODEL_BASE_URL: 'https://router.example.test/v1', CM_MODEL_API_KEY: 'k-test' };
    expect(configProblems(compat)).toEqual([]);
    expect(configProblems({ ...compat, CM_MODEL_API_KEY: '' })).toEqual(['CM_MODEL_API_KEY']);
    expect(configProblems({ ...compat, CM_MODEL_BASE_URL: 'http://router.example.test/v1' })).toEqual(['CM_MODEL_BASE_URL']);
    expect(configProblems({ ...compat, CM_MODEL_BASE_URL: 'not a url' })).toEqual(['CM_MODEL_BASE_URL']);
    expect(configProblems({ ...compat, CM_MODEL: 'offline', CM_MODEL_API_KEY: '' })).toEqual([]);
    expect(typeof modelOf('a/b', {})).toBe('string');
    const m = modelOf('vendor/model-x', { CM_MODEL_BASE_URL: 'https://router.example.test/v1', CM_MODEL_API_KEY: 'k-test' }) as { modelId: string };
    expect(m.modelId).toBe('vendor/model-x');
  });

  it('a provider credit or rate refusal maps to model_limit, which the page shows as the limit line', () => {
    expect(errorCode({ name: 'AI_APICallError', statusCode: 402 })).toBe('model_limit');
    expect(errorCode({ name: 'AI_RetryError', lastError: { statusCode: 429 } })).toBe('model_limit');
    expect(errorCode({ name: 'AI_APICallError', statusCode: 412 })).toBe('model_limit'); // a key's spend cap
    expect(errorCode({ name: 'AI_APICallError', statusCode: 500 })).toBe('turn_error');
    expect(isLimitError('model_limit')).toBe(true);
  });

  it('transcript recording is off in production unless explicitly allowed', () => {
    expect(recordDirOf({ NODE_ENV: 'production', CM_RECORD_DIR: '/data/rec' })).toBeUndefined();
    expect(recordDirOf({ NODE_ENV: 'production', CM_RECORD_DIR: '/data/rec', CM_RECORD_IN_PRODUCTION: '1' })).toBe('/data/rec');
    expect(recordDirOf({ NODE_ENV: 'development', CM_RECORD_DIR: '/tmp/rec' })).toBe('/tmp/rec');
    expect(recordDirOf({ NODE_ENV: 'production' })).toBeUndefined();
  });

  it('an app with a configuration problem fails closed: 503 on chat, gesture and health, no names or values in the body', async () => {
    const deps = testDeps({ createAgent: noAgent, unavailable: ['CM_MODEL'] });
    const s = session(deps);
    const res = await post({ sessionId: s.id, messages: [s.message, userMsg('u1', 'hello')] });
    expect(res.status).toBe(503);
    const g = await gesturePost(new Request('http://local.test/api/gesture', { method: 'POST', body: JSON.stringify({ sessionId: s.id, token: 't', instanceId: 'c-1-1', action: 'select', payload: {} }) }));
    expect(g.status).toBe(503);
    const h = await health();
    expect(h.status).toBe(503);
    const body = await h.text();
    expect(body).not.toContain('CM_MODEL');
    expect(JSON.parse(body)).toMatchObject({ ok: false });
    expect(s.store.transcript!.turns.length).toBe(1);
  });
});

describe('/api/health', () => {
  it('answers ok with the lock hash and version, and nothing secret', async () => {
    const deps = testDeps();
    const res = await health();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const body = await res.json();
    expect(body).toEqual({ ok: true, lockHash: deps.bot.lockHash, version: lock.meta.version, engine: deps.bot.engineVersion });
    expect(JSON.stringify(body)).not.toContain(deps.secrets.token);
  });
});

describe('security headers', () => {
  it('every response carries HSTS, nosniff, a referrer and a permissions policy, and a CSP with no third-party script', async () => {
    const rules = await (nextConfig as { headers: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]> }).headers();
    const all = rules.find((r) => r.source === '/:path*')!;
    const h = Object.fromEntries(all.headers.map((x) => [x.key.toLowerCase(), x.value]));
    expect(h['strict-transport-security']).toMatch(/max-age=\d{7,}/);
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['referrer-policy']).toBe('no-referrer');
    expect(h['permissions-policy']).toContain('camera=()');
    expect(h['x-frame-options']).toBe('DENY');
    const csp = h['content-security-policy'];
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toMatch(/default-src 'self'/);
    expect(csp.split(';').find((d) => d.trim().startsWith('script-src'))).not.toMatch(/https?:/);
  });

  it('the CSP keeps the lock image hosts and drops anything that is not a plain host', () => {
    const csp = contentSecurityPolicy(['images.example.org', "evil.example.org; script-src *"]);
    expect(csp).toContain('img-src \'self\' https://images.example.org');
    expect(csp).not.toContain('evil');
    expect(securityHeaders(csp).map((x) => x.key)).toContain('Strict-Transport-Security');
  });
});

describe('hosting files', () => {
  it('a self-contained app: .railway/railway.ts, .railwayignore, a lockfile, Node 24 and a start that honours PORT', () => {
    // Railway's infrastructure-as-code file replaces railway.json (D-302): read as text, never run by a test.
    expect(existsSync(join(here, 'railway.json'))).toBe(false);
    const iac = readFileSync(join(here, '.railway', 'railway.ts'), 'utf8');
    expect(iac).toContain("from 'railway/iac'");
    expect(iac).toContain("buildCommand: 'npm ci && npm run build'");
    expect(iac).toContain("start: 'npm run start'");
    expect(iac).toContain("healthcheck: '/api/health'");
    expect(iac).toContain("restartPolicyType: 'ON_FAILURE'");
    expect(iac).toContain('variables: { managed: false }');
    expect(iac).toMatch(/export const partial = name;/);
    expect(iac).toMatch(/if \(!name\) throw new Error/); // no default service name: apply must never create a second service
    expect(JSON.parse(readFileSync(join(here, 'package.json'), 'utf8')).devDependencies.railway).toMatch(/^\d+\.\d+\.\d+$/);
    expect(JSON.parse(readFileSync(join(here, 'tsconfig.json'), 'utf8')).exclude).toContain('.railway');
    // `railway up` honours .gitignore and, in a generated app, the .railwayignore `cm generate` writes.
    const lines = (f: string) => readFileSync(join(here, f), 'utf8').split('\n').map((l) => l.trim().replace(/\/$/, ''));
    for (const p of ['node_modules', '.next', '.report', '.env*']) expect(lines('.gitignore')).toContain(p);
    if (existsSync(join(here, 'generated', 'app-manifest.json'))) for (const p of ['node_modules', '.next', '.report', '.env*']) expect(lines('.railwayignore')).toContain(p);
    expect(existsSync(join(here, 'package-lock.json'))).toBe(true);
    const pkg = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'));
    expect(pkg.engines.node).toMatch(/24/);
    expect(pkg.scripts.start).toMatch(/^next start/);
    expect(pkg.scripts.start).not.toMatch(/-p\s+\d/);
  });
});
