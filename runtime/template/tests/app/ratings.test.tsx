// ratings.test.tsx — per-answer ratings (PLAN step 63, D-317; docs/components/ratings.md). All offline: delivery goes
// through a recording fetch stub. The route reads the rated answer and its question from the session transcript; the
// view shows the thumbs only when the page passes rating labels, never on the welcome, and locks them once sent.
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { POST as ratingPost } from '@/app/api/rating/route';
import { POST as chatPost } from '@/app/api/chat/route';
import { appBot } from '@/lib/app-bot';
import type { Bot } from '@/lib/bot';
import { limiter, DEFAULT_LIMITS } from '@/lib/limits';
import { ratingsProblems, ratingsChannel } from '@/lib/config-check';
import { ratingLabels, ratingsOffered, ratingLimiter, ratingCaps, ratingIssue, cleanComment, MAX_COMMENT, type RatingLabels } from '@/lib/ratings';
import { RatingView, RatingBar, ratingBody, sendRating, ratingStep, ratingFocus, RATING_START, ratable, type RatingState } from '@/components/thread/Rating';
import { Thread } from '@/components/thread/Thread';
import { testDeps, session, userMsg, sseChunks, lang } from './helpers';
import type { Deps } from '@/lib/deps';

const P = { class: 'default', decided: '2026-12-01' };
const LINES: RatingLabels = { up: 'Good answer', down: 'Poor answer', placeholder: 'What did not work, or what would you change?', helper: 'Sign your comment at the end.',
  send: 'Send', cancel: 'Cancel', thanks: 'Thank you, sent.', failure: 'That did not send. Please try again later.' };

/** The app's bot without ratings: no ratings block and none of its own rating labels (a bot may approve its own). */
function unratedBot(): Bot {
  const lock = structuredClone(appBot.lock);
  delete lock.ratings;
  lock.approved_content = lock.approved_content.filter((c: { key: string }) => !c.key.startsWith('rating.'));
  return { ...appBot, lock };
}
/** The app's bot with a ratings block and its eight labels in every language, in place of any of its own. */
function ratedBot(): Bot {
  const lock = unratedBot().lock;
  for (const [k, text] of Object.entries(LINES)) lock.approved_content.push({ key: `rating.${k}`, kind: 'label', text: Object.fromEntries(appBot.languages.map((l) => [l, text])), placement: { where: 'on_demand' }, provenance: P });
  lock.ratings = { ...Object.fromEntries(Object.keys(LINES).map((k) => [`${k}_ref`, `rating.${k}`])), provenance: P };
  return { ...appBot, lock };
}
const REASONS = [{ id: 'wrong', text: 'Wrong answer' }, { id: 'unclear', text: 'Hard to follow' }, { id: 'slow', text: 'Too slow' }];
const OTHER = 'xx'; // a second language the labels differ in
/** ratedBot with a closed list of thumbs-down reasons (D-326), their labels in every language. */
function reasonBot(): Bot {
  const b = ratedBot();
  for (const r of REASONS) b.lock.approved_content.push({ key: `rating.reason.${r.id}`, kind: 'label', text: { ...Object.fromEntries(appBot.languages.map((l) => [l, r.text])), [OTHER]: `${r.text} (${OTHER})` }, placement: { where: 'on_demand' }, provenance: P });
  b.lock.ratings.reasons = REASONS.map((r) => ({ id: r.id, label_ref: `rating.reason.${r.id}` }));
  return b;
}
const GH = { CM_RATINGS_GITHUB_REPO: 'example-owner/demo-feedback', CM_RATINGS_GITHUB_TOKEN: 'tok-test' };
type Call = { url: string; init: { method: string; headers: Record<string, string>; body: string } };
function recorder(ok = true) {
  const calls: Call[] = [];
  return { calls, fetch: async (url: string, init: Call['init']) => { calls.push({ url, init }); return { ok, status: ok ? 201 : 500 }; } };
}
const post = (body: unknown, headers: Record<string, string> = {}) =>
  ratingPost(new Request('http://local.test/api/rating', { method: 'POST', body: JSON.stringify(body), headers: { 'x-real-ip': '203.0.113.20', ...headers } }));

/** A session whose transcript holds turn 0, a user turn (stored redacted) and the assistant turn m-2. */
function rated(over: Partial<Deps> = {}, ok = true) {
  const rec = recorder(ok);
  const logs: { event: string; code?: string; name?: string; status?: number | 'network' }[] = [];
  const deps = testDeps({ bot: ratedBot(), env: GH, fetch: rec.fetch, log: (r) => logs.push(r), ratingLimits: ratingLimiter(), ...over });
  const s = session(deps, 'session-rating-1');
  const t = s.store.transcript!;
  t.turns.push({ index: 1, role: 'user', at: '2026-03-07T10:00:01Z', state: 'free', text: 'When is the desk open? Write to [email#1].' });
  t.turns.push({ index: 2, role: 'assistant', at: '2026-03-07T10:00:02Z', state: 'free', language: lang, route: 'canned', text: 'The desk is open in the afternoon.', contentKeys: [], steps: [], toolCalls: [], components: [], guard: [] });
  return { deps, s, rec, logs };
}

describe('POST /api/rating', () => {
  it('delivers a GitHub issue built from the transcript: question as stored, answer, comment as typed, no session id or address', async () => {
    const { s, rec, logs } = rated();
    const comment = 'The hours were vague. Signed, Sam (sam@example.org, +44 20 7946 0000)';
    const res = await post({ sessionId: s.id, messageId: 'm-2', rating: 'down', comment, question: 'a question the client made up', answer: 'an answer the client made up' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(rec.calls).toHaveLength(1);
    const { url, init } = rec.calls[0];
    expect(url).toBe('https://api.github.com/repos/example-owner/demo-feedback/issues');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ authorization: 'Bearer tok-test', accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'content-type': 'application/json' });
    expect(init.headers['user-agent']).toBeTruthy();
    const issue = JSON.parse(init.body);
    expect(Object.keys(issue).sort()).toEqual(['body', 'labels', 'title']);
    expect(issue.labels).toEqual(['feedback', 'thumbs-down']);
    expect(issue.title).toBe('Feedback: 👎 When is the desk open? Write to [email#1].');
    expect(issue.body).toContain('When is the desk open? Write to [email#1].');
    expect(issue.body).toContain('The desk is open in the afternoon.');
    expect(issue.body).toContain(comment); // the comment exactly as typed, email and phone included
    expect(issue.body).toContain(`**Language:** ${lang}`);
    expect(issue.body).toMatch(/\*\*Time \(UTC\):\*\* \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z/);
    expect(issue.body).toContain(`lock ${appBot.lockHash.slice(0, 12)}`);
    expect(issue.body).toContain(appBot.lock.meta.version);
    for (const never of [s.id, '203.0.113.20', 'made up']) expect(init.body).not.toContain(never);
    // The log: event names and codes only.
    expect(logs).toEqual([{ event: 'rating-sent', code: 'down' }]);
    expect(s.store.rated?.has('m-2')).toBe(true);
    expect(s.store.transcript!.turns).toHaveLength(3); // nothing written to the transcript
  });

  it('a thumbs up with an empty comment is allowed; the title and labels say up', async () => {
    const { s, rec } = rated();
    expect((await post({ sessionId: s.id, messageId: 'm-2', rating: 'up' })).status).toBe(200);
    const issue = JSON.parse(rec.calls[0].init.body);
    expect(issue.labels).toEqual(['feedback', 'thumbs-up']);
    expect(issue.title.startsWith('Feedback: 👍 ')).toBe(true);
    expect(issue.body).toContain('_No comment._');
  });

  it('one rating per message: a second one is refused with 409 and sends nothing', async () => {
    const { s, rec } = rated();
    expect((await post({ sessionId: s.id, messageId: 'm-2', rating: 'up' })).status).toBe(200);
    const again = await post({ sessionId: s.id, messageId: 'm-2', rating: 'down', comment: 'changed my mind' });
    expect(again.status).toBe(409);
    expect((await again.json()).code).toBe('already_rated');
    expect(rec.calls).toHaveLength(1);
  });

  it('an unknown session is 403 and an unknown message 404; nothing is sent or stored', async () => {
    const { deps, s, rec } = rated();
    const r1 = await post({ sessionId: 'made-up-rating-id', messageId: 'm-2', rating: 'up' });
    expect(r1.status).toBe(403);
    expect(deps.adapter.peek('made-up-rating-id')).toBeUndefined();
    for (const messageId of ['m-0', 'm-1', 'm-9', 'limit-1', 'x', '']) {
      const r = await post({ sessionId: s.id, messageId, rating: 'up' });
      expect(r.status, messageId).toBe(404);
      expect((await r.json()).code).toBe('unknown_message');
    }
    expect(rec.calls).toHaveLength(0);
    expect(s.store.rated?.size ?? 0).toBe(0);
  });

  it('refuses a bad rating and a comment over 1000 characters; control characters are removed, the rest kept', async () => {
    const { s, rec } = rated();
    expect((await post({ sessionId: s.id, messageId: 'm-2', rating: 'meh' })).status).toBe(400);
    expect((await post({ sessionId: s.id, messageId: 'm-2', rating: 'up', comment: 'x'.repeat(MAX_COMMENT + 1) })).status).toBe(400);
    expect((await post({ sessionId: s.id, messageId: 'm-2', rating: 'up', comment: { text: 'no' } })).status).toBe(400);
    expect(rec.calls).toHaveLength(0);
    expect(cleanComment('a\u0000b\u0007c\nd\te\u009B')).toBe('abc\nd\te');
    expect(cleanComment('é'.repeat(MAX_COMMENT))).toBe('é'.repeat(MAX_COMMENT));
    expect(cleanComment('   ')).toBe('');
  });

  it('a failed delivery is 502 with the failure code, stores nothing, and the message can be rated again', async () => {
    const { deps, s, rec, logs } = rated({}, false);
    const r = await post({ sessionId: s.id, messageId: 'm-2', rating: 'up', comment: 'hi' });
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ ok: false, code: 'delivery_failed' });
    expect(s.store.rated?.has('m-2')).toBe(false);
    // The log names the channel's status (D-318); the visitor's answer does not.
    expect(logs).toEqual([{ event: 'rating-refused', code: 'delivery_failed', status: 500 }]);
    deps.fetch = recorder(true).fetch;
    expect((await post({ sessionId: s.id, messageId: 'm-2', rating: 'up', comment: 'hi' })).status).toBe(200);
    expect(rec.calls).toHaveLength(1);
    // A fetch that throws is a failure too.
    const t = rated({ fetch: async () => { throw new Error('offline'); } });
    expect((await post({ sessionId: t.s.id, messageId: 'm-2', rating: 'up' })).status).toBe(502);
    expect(t.logs).toEqual([{ event: 'rating-refused', code: 'delivery_failed', status: 'network' }]);
    // A refused token: 403 reaches the log, never the visitor.
    const f = rated({ fetch: async () => ({ ok: false, status: 403 }) });
    const r403 = await post({ sessionId: f.s.id, messageId: 'm-2', rating: 'down' });
    expect(await r403.json()).toEqual({ ok: false, code: 'delivery_failed' });
    expect(f.logs).toEqual([{ event: 'rating-refused', code: 'delivery_failed', status: 403 }]);
  });

  it('the client rate the gestures share, and the rating cap per session and per day', async () => {
    const a = rated({ limits: limiter({ ...DEFAULT_LIMITS, ratePerMin: 1 }) });
    expect((await post({ sessionId: a.s.id, messageId: 'm-9', rating: 'up' })).status).toBe(404);
    const limited = await post({ sessionId: a.s.id, messageId: 'm-2', rating: 'up' });
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBeTruthy();
    expect(a.rec.calls).toHaveLength(0);

    const b = rated({ ratingLimits: ratingLimiter({ perSessionPerMin: 3, dailyCap: 50 }) });
    for (let i = 3; i <= 7; i += 2) {
      b.s.store.transcript!.turns.push({ index: i, role: 'user', at: 'x', state: 'free', text: `q${i}` }, { index: i + 1, role: 'assistant', at: 'x', state: 'free', language: lang, text: `a${i}` });
    }
    const codes = [];
    for (const m of ['m-2', 'm-4', 'm-6', 'm-8']) codes.push((await post({ sessionId: b.s.id, messageId: m, rating: 'up' })).status);
    expect(codes).toEqual([200, 200, 200, 429]);
    expect(b.rec.calls).toHaveLength(3);

    const cap = ratingLimiter({ perSessionPerMin: 100, dailyCap: 2 });
    const t0 = Date.parse('2026-12-02T23:59:00Z');
    expect([cap.take('a', t0), cap.take('b', t0), cap.take('c', t0)]).toEqual([null, null, 'rating_daily_cap']);
    expect(cap.take('c', t0 + 120_000)).toBeNull(); // a new UTC day
    expect(ratingCaps({})).toEqual({ perSessionPerMin: 3, dailyCap: 50 });
    expect(ratingCaps({ CM_RATINGS_PER_SESSION_MIN: '5', CM_RATINGS_DAILY_CAP: 'lots' })).toEqual({ perSessionPerMin: 5, dailyCap: 50 });
  });

  it('is off (404, nothing sent) without the lock opt-in or without a channel', async () => {
    const rec = recorder();
    const deps = testDeps({ env: GH, fetch: rec.fetch }); // the app's lock: no ratings block
    const s = session(deps, 'session-rating-off');
    expect((await post({ sessionId: s.id, messageId: 'm-1', rating: 'up' })).status).toBe(404);
    const noChannel = rated({ env: {} });
    const r = await post({ sessionId: noChannel.s.id, messageId: 'm-2', rating: 'up' });
    expect(r.status).toBe(404);
    expect((await r.json()).code).toBe('ratings_off');
    expect(rec.calls.length + noChannel.rec.calls.length).toBe(0);
  });

  it('the message id of a real turn is the transcript turn the route rates', async () => {
    const { deps, s, rec } = rated({ createAgent: () => { throw new Error('a canned turn builds no agent'); } });
    s.store.transcript!.turns.splice(1);
    const trig = deps.bot.lock.escalation.triggers.find((t: { recogniser?: unknown; action: string }) => t.recogniser && t.action !== 'offer-handoff');
    const question = trig.recogniser.corpus.must_match[lang][0];
    const chunks = await sseChunks(await chatPost(new Request('http://local.test/api/chat', { method: 'POST', body: JSON.stringify({ sessionId: s.id, messages: [s.message, userMsg('u1', question)] }) })));
    const messageId = String(chunks.find((c) => c.type === 'start')?.messageId);
    expect(messageId).toMatch(/^m-\d+$/);
    expect((await post({ sessionId: s.id, messageId, rating: 'up' })).status).toBe(200);
    const body = JSON.parse(rec.calls[0].init.body).body as string;
    expect(body).toContain(question);
    expect(body).toContain(String(s.store.transcript!.turns[Number(messageId.slice(2))].text));
  });

  it('the Slack webhook is the alternative channel, posting the same text', async () => {
    const { s, rec } = rated({ env: { CM_RATINGS_SLACK_WEBHOOK_URL: 'https://hooks.example.test/T/B/C' } });
    expect((await post({ sessionId: s.id, messageId: 'm-2', rating: 'up', comment: 'ok' })).status).toBe(200);
    expect(rec.calls[0].url).toBe('https://hooks.example.test/T/B/C');
    expect(JSON.parse(rec.calls[0].init.body).text).toContain('The desk is open in the afternoon.');
  });

  it('an issue body fences user text so it cannot become markdown or a mention', () => {
    const issue = ratingIssue(ratedBot(), 'up', { index: 2, question: 'see ```code``` @someone', answer: 'ok', language: lang }, 'thanks @team', 0);
    expect(issue.body).toContain('````text\nsee ```code``` @someone\n````');
    expect(issue.body).toContain('```text\nthanks @team\n```');
  });
});

describe('configuration', () => {
  it('names a token without a repository and a repository without a token, never their values', () => {
    expect(ratingsProblems({})).toEqual([]);
    expect(ratingsProblems(GH)).toEqual([]);
    const p1 = ratingsProblems({ CM_RATINGS_GITHUB_TOKEN: 'secret-token-1' });
    expect(p1).toEqual(['CM_RATINGS_GITHUB_REPO']);
    expect(JSON.stringify(p1)).not.toContain('secret-token-1');
    expect(ratingsProblems({ CM_RATINGS_GITHUB_REPO: 'example-owner/demo-feedback' })).toEqual(['CM_RATINGS_GITHUB_TOKEN']);
    expect(ratingsProblems({ ...GH, CM_RATINGS_GITHUB_REPO: 'not a repo' })).toEqual(['CM_RATINGS_GITHUB_REPO']);
    expect(ratingsProblems({ CM_RATINGS_SLACK_WEBHOOK_URL: 'http://hooks.example.test/x' })).toEqual(['CM_RATINGS_SLACK_WEBHOOK_URL']);
    expect(ratingsChannel({ CM_RATINGS_GITHUB_TOKEN: 'secret-token-1' })).toBeNull();
    expect(ratingsChannel(GH)).toEqual({ kind: 'github', repo: 'example-owner/demo-feedback', token: 'tok-test' });
  });

  it('the page offers ratings only with the lock opt-in and a channel, with the lock labels per language', () => {
    expect(ratingsOffered(ratedBot(), GH)).toBe(true);
    expect(ratingsOffered(ratedBot(), {})).toBe(false);
    expect(ratingsOffered(unratedBot(), GH)).toBe(false);
    expect(ratingLabels(ratedBot(), lang)).toEqual(LINES);
    expect(ratingLabels(unratedBot(), lang)).toBeNull();
  });
});

describe('thumbs-down reasons (D-326)', () => {
  const reasonLines = reasonBot() && ratingLabels(reasonBot(), lang)!;

  it('the labels carry the reasons in lock order; a lock without them has none', () => {
    expect(reasonLines.reasons).toEqual(REASONS.map((r) => ({ id: r.id, label: r.text })));
    expect(ratingLabels(ratedBot(), lang)).toEqual(LINES); // unchanged without reasons
  });

  it('the visitor\'s language picks the label; the issue uses the default language', () => {
    const b = reasonBot();
    for (const c of b.lock.approved_content as { key: string; text: Record<string, string> }[]) if (c.key.startsWith('rating.') && !c.text[OTHER]) c.text[OTHER] = `${c.text[lang]} (${OTHER})`;
    expect(ratingLabels(b, OTHER)?.reasons?.[0]).toEqual({ id: 'wrong', label: `Wrong answer (${OTHER})` });
    expect(ratingLabels(b, lang)?.reasons?.[0].label).toBe('Wrong answer');
    const t = { index: 2, question: 'q', answer: 'a', language: OTHER };
    expect(ratingIssue(b, 'down', t, '', 0, ['wrong']).body).toContain('- `wrong`: `Wrong answer`');
    expect(ratingIssue(b, 'down', t, '', 0, ['wrong']).body).not.toContain(OTHER + ')');
  });

  it('a label with a backtick cannot break out of its code span in the issue body', () => {
    const b = reasonBot();
    b.lock.approved_content.find((c: { key: string }) => c.key === 'rating.reason.wrong').text[lang] = 'Wrong `@someone` answer';
    const body = ratingIssue(b, 'down', { index: 2, question: 'q', answer: 'a', language: lang }, '', 0, ['wrong']).body;
    expect(body).toContain("- `wrong`: `Wrong '@someone' answer`");
  });

  it('the request body: down with chips sends the ids, up sends none, down with no chip sends none', () => {
    const base = { ...RATING_START, comment: 'c' };
    expect(ratingBody('s', 'm-2', { ...base, chosen: 'down', reasons: ['wrong', 'slow'] })).toEqual({ sessionId: 's', messageId: 'm-2', rating: 'down', comment: 'c', reasons: ['wrong', 'slow'] });
    expect(ratingBody('s', 'm-2', { ...base, chosen: 'up', reasons: ['wrong'] })).not.toHaveProperty('reasons');
    expect(ratingBody('s', 'm-2', { ...base, chosen: 'down', reasons: [] })).not.toHaveProperty('reasons');
  });

  it('E67 M13: a send posts ratingBody as JSON to /api/rating, once; ok only for a 2xx answer, false when the fetch throws', async () => {
    const real = globalThis.fetch;
    const calls: [unknown, RequestInit | undefined][] = [];
    const answer = (r: Response | Error) => { globalThis.fetch = (async (url: unknown, init?: RequestInit) => { calls.push([url, init]); if (r instanceof Error) throw r; return r; }) as typeof fetch; };
    const s = { ...RATING_START, phase: 'open' as const, chosen: 'down' as const, comment: 'c', reasons: ['wrong'] };
    try {
      answer(new Response(null, { status: 204 }));
      expect(await sendRating('s-12345678', 'm-2', s)).toBe(true);
      expect(calls).toHaveLength(1);
      expect(calls[0][0]).toBe('/api/rating');
      expect(calls[0][1]).toMatchObject({ method: 'POST', headers: { 'content-type': 'application/json' } });
      expect(JSON.parse(String(calls[0][1]!.body))).toEqual(ratingBody('s-12345678', 'm-2', s));
      answer(new Response(null, { status: 500 }));
      expect(await sendRating('s-12345678', 'm-2', s)).toBe(false);
      answer(new Error('offline'));
      expect(await sendRating('s-12345678', 'm-2', s)).toBe(false);
      expect(calls).toHaveLength(3);
    } finally { globalThis.fetch = real; }
  });

  it('E67 M14: opening lands on the first reason chip (down with reasons) or the field; a cancel returns to the thumb', () => {
    // A fake root answers the effect's selectors from the rendered markup, so a renamed class fails here too.
    const el = (name: string) => ({ name, focused: 0, focus() { this.focused++; } });
    const field = el('field');
    const rootOf = (state: RatingState, labels: RatingLabels) => {
      const html = renderToStaticMarkup(<RatingView messageId="m-2" labels={labels} state={state} on={() => {}} />);
      const has = (sel: string) => sel === '.rating-reasons .chip' ? /class="rating-reasons"[^]*?class="chip"/.test(html)
        : /^\.thumb\.(up|down)$/.test(sel) ? html.includes(`class="thumb ${sel.slice(7)}"`) : false;
      return { querySelector: (sel: string) => has(sel) ? el(sel) : null };
    };
    const down = ratingStep(RATING_START, { type: 'tap', thumb: 'down' });
    const up = ratingStep(RATING_START, { type: 'tap', thumb: 'up' });
    expect(ratingFocus(true, false, 'open', 'down', rootOf(down, reasonLines), field)).toMatchObject({ name: '.rating-reasons .chip' });
    expect(ratingFocus(true, false, 'open', 'up', rootOf(up, reasonLines), field)).toBe(field);
    expect(ratingFocus(true, false, 'open', 'down', rootOf(down, LINES), field)).toBe(field);
    const cancelled = ratingStep(down, { type: 'cancel' });
    expect(ratingFocus(false, true, cancelled.phase, 'down', rootOf(cancelled, reasonLines), field)).toMatchObject({ name: '.thumb.down' });
    // No move while the box stays open, after a send, or on the first render.
    expect(ratingFocus(true, true, 'open', 'down', rootOf(down, reasonLines), field)).toBeNull();
    expect(ratingFocus(false, true, 'sent', 'down', rootOf(down, reasonLines), field)).toBeNull();
    expect(ratingFocus(false, false, 'idle', 'up', rootOf(RATING_START, LINES), field)).toBeNull();
    expect(ratingFocus(true, false, 'open', 'down', null, field)).toBe(field);
  });

  it('the chips are a group named by the down thumb; sending disables them; cancel and a tap on up clear them', () => {
    const open = ratingStep(RATING_START, { type: 'tap', thumb: 'down' });
    const html = renderToStaticMarkup(<RatingView messageId="m-2" labels={reasonLines} state={open} on={() => {}} />);
    expect(html).toContain('role="group" aria-labelledby="rating-m-2-down"');
    expect(html).toContain('id="rating-m-2-down"');
    expect(html).not.toMatch(/class="chip"[^>]*disabled/);
    const on = ratingStep(open, { type: 'reason', id: 'wrong' });
    const sending = renderToStaticMarkup(<RatingView messageId="m-2" labels={reasonLines} state={ratingStep(on, { type: 'send' })} on={() => {}} />);
    expect(sending.match(/class="chip" aria-pressed="(?:true|false)" disabled=""/g)?.length).toBe(3);
    expect(ratingStep(on, { type: 'cancel' }).reasons).toEqual([]);
    expect(ratingStep(ratingStep(on, { type: 'cancel' }), { type: 'tap', thumb: 'down' }).reasons).toEqual([]);
  });

  it('a lock whose reason has no label in the visitor\'s language offers no ratings in it', () => {
    const b = reasonBot();
    expect(ratingLabels(b, 'zz')).toBeNull();
    b.lock.approved_content.find((c: { key: string }) => c.key === 'rating.reason.slow').text[lang] = '';
    expect(ratingLabels(b, lang)).toBeNull();
  });

  it('shown as toggle chips after a thumbs-down only; a thumbs-up shows none', () => {
    const view = (state: RatingState) => renderToStaticMarkup(<RatingView messageId="m-2" labels={reasonLines} state={state} on={() => {}} />);
    const down = view(ratingStep(RATING_START, { type: 'tap', thumb: 'down' }));
    for (const r of REASONS) expect(down).toContain(`>${r.text}</button>`);
    expect(down.match(/class="chip"/g)?.length).toBe(3);
    expect(down).toContain('<textarea'); // alongside the comment box
    expect(view(ratingStep(RATING_START, { type: 'tap', thumb: 'up' }))).not.toContain('chip');
    expect(view(RATING_START)).not.toContain('chip');
    const on = ratingStep(ratingStep(ratingStep(RATING_START, { type: 'tap', thumb: 'down' }), { type: 'reason', id: 'wrong' }), { type: 'reason', id: 'slow' });
    expect(on.reasons).toEqual(['wrong', 'slow']);
    expect(view(on).match(/class="chip" aria-pressed="true"/g)?.length).toBe(2);
    expect(ratingStep(on, { type: 'reason', id: 'wrong' }).reasons).toEqual(['slow']); // toggles off
    expect(ratingStep(on, { type: 'tap', thumb: 'up' }).reasons).toEqual([]); // changing to up drops them
    expect(ratingStep(ratingStep(RATING_START, { type: 'tap', thumb: 'up' }), { type: 'reason', id: 'wrong' }).reasons).toEqual([]);
    expect(ratingStep(RATING_START, { type: 'reason', id: 'wrong' })).toBe(RATING_START);
  });

  it('an unknown id, a non-list, or reasons on a thumbs-up are 400 reasons_invalid and send nothing', async () => {
    const { s, rec, logs } = rated({ bot: reasonBot() });
    for (const reasons of [['wrong', 'made-up'], 'wrong', [1], [{ id: 'wrong' }], null]) {
      const r = await post({ sessionId: s.id, messageId: 'm-2', rating: 'down', reasons });
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ ok: false, code: 'reasons_invalid' });
    }
    expect((await post({ sessionId: s.id, messageId: 'm-2', rating: 'up', reasons: ['wrong'] })).status).toBe(400);
    expect(rec.calls).toHaveLength(0);
    expect(s.store.rated?.size ?? 0).toBe(0);
    expect(logs.every((l) => l.event === 'rating-refused' && l.code === 'reasons_invalid')).toBe(true);
    // A lock with no reasons refuses every id.
    const none = rated();
    expect((await post({ sessionId: none.s.id, messageId: 'm-2', rating: 'down', reasons: ['wrong'] })).status).toBe(400);
  });

  it('duplicate ids collapse; the issue body lists the ids with their labels, in lock order; no extra GitHub label; the log keeps ids only', async () => {
    const { s, rec, logs } = rated({ bot: reasonBot() });
    const res = await post({ sessionId: s.id, messageId: 'm-2', rating: 'down', reasons: ['slow', 'wrong', 'slow', 'wrong'], comment: 'ok' });
    expect(res.status).toBe(200);
    const issue = JSON.parse(rec.calls[0].init.body);
    expect(issue.body).toContain('### Reasons\n- `wrong`: `Wrong answer`\n- `slow`: `Too slow`\n\n### Comment');
    expect(issue.body.match(/- `slow`/g)).toHaveLength(1);
    expect(issue.labels).toEqual(['feedback', 'thumbs-down']);
    expect(logs).toEqual([{ event: 'rating-sent', code: 'down', reasons: ['wrong', 'slow'] }]);
    expect(JSON.stringify(logs)).not.toContain('Wrong answer');
  });

  it('reasons: [] on a thumbs-up is accepted', async () => {
    const { s } = rated({ bot: reasonBot() });
    expect((await post({ sessionId: s.id, messageId: 'm-2', rating: 'up', reasons: [] })).status).toBe(200);
  });

  it('without reasons the issue has no Reasons section; reasons: [] is accepted', async () => {
    const { s, rec } = rated({ bot: reasonBot() });
    expect((await post({ sessionId: s.id, messageId: 'm-2', rating: 'down', reasons: [] })).status).toBe(200);
    expect(JSON.parse(rec.calls[0].init.body).body).not.toContain('### Reasons');
  });
});

describe('the rating in the view', () => {
  const labels = { title: 'T', input: 'Message', send: 'Send', language: 'Language', you: 'You said', assistant: 'Assistant said', error: 'Something went wrong.', retry: 'Try again' };
  const thread = (id: string, ratings?: Record<string, RatingLabels>) => renderToStaticMarkup(
    <Thread sessionId="s-12345678" initial={{ id, role: 'assistant', parts: [{ type: 'text', text: 'Hello.' }] }} languages={['en']} language="en" styles={{}} labels={labels} ratings={ratings} />);
  const view = (state: RatingState) => renderToStaticMarkup(<RatingView messageId="m-2" labels={LINES} state={state} on={() => {}} />);

  it('thumbs only when the page passes ratings, and never on the welcome (turn 0)', () => {
    expect(thread('m-3')).not.toContain('thumb');
    expect(thread('m-0', { en: LINES })).not.toContain('thumb');
    const html = thread('m-3', { en: LINES });
    expect(html.match(/class="thumb /g)?.length).toBe(2);
    expect(ratable('m-0')).toBe(false);
    expect(ratable('m-12')).toBe(true);
    expect(ratable('limit-abc')).toBe(false);
  });

  it('two named icon buttons and no visible question text; nothing is sent on mount', () => {
    let calls = 0;
    const saved = globalThis.fetch;
    globalThis.fetch = (async () => { calls++; return new Response('{}'); }) as typeof fetch;
    try {
      const html = renderToStaticMarkup(<RatingBar sessionId="s-12345678" messageId="m-2" labels={LINES} />);
      expect(html).toContain('aria-label="Good answer"');
      expect(html).toContain('aria-label="Poor answer"');
      expect(html).toContain('aria-pressed="false"');
      expect(html).toContain('aria-expanded="false"');
      expect(html).toContain('aria-controls="rating-m-2"');
      expect(html).not.toMatch(/useful|<textarea/);
      expect(html.replace(/<[^>]+>/g, '')).toBe(''); // icons only: the names are accessible names
    } finally { globalThis.fetch = saved; }
    expect(calls).toBe(0);
  });

  it('a tap opens the box: the comment field named by its placeholder, the helper line, send and cancel', () => {
    const open = ratingStep(RATING_START, { type: 'tap', thumb: 'down' });
    expect(open).toEqual({ phase: 'open', chosen: 'down', comment: '', reasons: [] });
    const html = view(open);
    expect(html).toContain('<textarea');
    expect(html).toContain(`aria-label="${LINES.placeholder}"`);
    expect(html).toContain(`placeholder="${LINES.placeholder}"`);
    expect(html).toContain('maxLength="1000"');
    expect(html).toContain('aria-describedby="rating-m-2-help"');
    expect(html).toContain(`id="rating-m-2-help">${LINES.helper}</p>`);
    expect(html).toContain('id="rating-m-2"');
    expect(html).toContain(`>${LINES.send}</button>`);
    expect(html).toContain(`>${LINES.cancel}</button>`);
    expect(html).toMatch(/aria-label="Poor answer" aria-pressed="true" aria-expanded="true"/);
    expect(ratingStep(open, { type: 'cancel' })).toEqual(RATING_START);
  });

  it('send with an empty comment; once sent the thumbs lock and the thanks is announced; a failure shows the failure line', () => {
    const open = ratingStep(RATING_START, { type: 'tap', thumb: 'up' });
    const sending = ratingStep(open, { type: 'send' });
    expect(sending.phase).toBe('sending');
    const sent = ratingStep(sending, { type: 'done', ok: true });
    const html = view(sent);
    expect(html.match(/disabled=""/g)?.length).toBe(2);
    expect(html).toContain(`role="status">${LINES.thanks}</p>`);
    expect(html).not.toContain('<textarea');
    expect(ratingStep(sent, { type: 'tap', thumb: 'down' })).toBe(sent); // locked
    const failed = ratingStep(ratingStep(open, { type: 'send' }), { type: 'done', ok: false });
    expect(view(failed)).toContain(`role="alert">${LINES.failure}</p>`);
    expect(view(failed)).toContain('<textarea');
    expect(ratingStep(failed, { type: 'send' }).phase).toBe('sending');
    expect(ratingStep(RATING_START, { type: 'send' })).toBe(RATING_START); // nothing to send before a tap
  });
});
