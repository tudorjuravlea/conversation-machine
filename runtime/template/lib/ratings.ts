// ratings.ts — per-answer ratings for test demos (PLAN step 63, D-317; docs/components/ratings.md).
//
// Opt-in twice: the lock has a `ratings` block (its eight label references, CM-LOCK-048) AND the server has a delivery
// channel (ratingsChannel). Only then does the page show the thumbs (ratingsOffered), so a visitor is never offered a
// form that cannot be sent (as D-303 for the hand-off). A lock without `ratings` changes nothing.
//
//   ratingsChannel(env), ratingsProblems(env)   the channel and the configuration check (lib/config-check.ts)
//   ratingCaps(env)        CM_RATINGS_PER_SESSION_MIN (default 3) and CM_RATINGS_DAILY_CAP (default 50)
//   ratingLimiter(caps)    { take(sessionId, now) }: the rating's own cap, in memory, per process
//   handleRating(...)      POST /api/rating after the route's access checks: finds the rated assistant turn and the user
//                          turn before it in the SESSION TRANSCRIPT (never text from the client), delivers, and marks the
//                          message rated. The question is the stored (redacted) user text; the comment is delivered as
//                          typed (testers sign it), capped at MAX_COMMENT code points with control characters removed.
//                          Nothing of a rating is written to the transcript, the store (beyond the rated message id) or the
//                          log, which gets event names and codes only (and, for a failed send, the channel's HTTP status
//                          or 'network', D-318), and, for a sent rating, the thumbs-down reason ids (D-326; never a label).
//   D-326: `ratings.reasons` (a closed list, at most 5) are offered after a thumbs-down only; `reasons: string[]` in the body
//   is refused (400 reasons_invalid) when an id is not the lock's or the rating is up, de-duplicated, and written into the
//   issue as ids with their default-language labels. No model sees them; the log keeps ids only; no GitHub label is added.
import type { Bot, Lock } from './bot';
import { say } from './bot';
import type { SessionStore } from '@/agent/data';
import type { DeliveryEnv, DeliveryFetch } from './delivery';
import { ratingsChannel, type RatingsChannel } from './config-check';

export { ratingsChannel, ratingsProblems, type RatingsChannel } from './config-check';

export const RATING_REFS = ['up_ref', 'down_ref', 'placeholder_ref', 'helper_ref', 'send_ref', 'cancel_ref', 'thanks_ref', 'failure_ref'] as const;
export type RatingLabels = { up: string; down: string; placeholder: string; helper: string; send: string; cancel: string; thanks: string; failure: string; reasons?: { id: string; label: string }[] };
export const MAX_COMMENT = 1000;
export const MESSAGE_ID = /^m-(\d{1,6})$/;
export const DEFAULT_RATING_CAPS = { perSessionPerMin: 3, dailyCap: 50 };
type Env = DeliveryEnv;

/** The rating labels in `lang`, or null when the lock has no `ratings` block (or a label is empty). */
export function ratingLabels(bot: Bot, lang: string): RatingLabels | null {
  const r = (bot.lock as Lock).ratings as Record<string, string> | undefined;
  if (!r) return null;
  const out = Object.fromEntries(RATING_REFS.map((k) => [k.replace(/_ref$/, ''), say(bot, r[k], lang)])) as Omit<RatingLabels, 'reasons'>;
  if (!Object.values(out).every(Boolean)) return null;
  // D-326: the optional closed list of thumbs-down reasons, labels in `lang`; a reason with no label drops the whole block.
  const reasons = ratingReasons(bot).map((x) => ({ id: x.id, label: say(bot, x.label_ref, lang) }));
  if (reasons.some((x) => !x.label)) return null;
  return reasons.length ? { ...out, reasons } : out;
}

/** The lock's thumbs-down reasons in lock order (D-326), or none. */
export function ratingReasons(bot: Bot): { id: string; label_ref: string }[] {
  const r = (bot.lock as Lock).ratings?.reasons;
  return Array.isArray(r) ? r : [];
}

/** The reason ids the request names: lock-order and de-duplicated (so never more than the lock's count); none when absent; null when present but not an array of strings (`null` included, E72-10), an id is not the lock's, or the rating is up. */
export function cleanReasons(bot: Bot, rating: Rating, v: unknown): string[] | null {
  if (v === undefined) return [];
  if (!Array.isArray(v)) return null;
  if (!v.length) return [];
  if (rating !== 'down') return null;
  const known = ratingReasons(bot).map((x) => x.id);
  if (!v.every((x) => typeof x === 'string' && known.includes(x))) return null;
  return known.filter((id) => v.includes(id));
}

/** The page shows the thumbs only when the lock opts in and a channel can send (never a form that cannot be sent). */
export function ratingsOffered(bot: Bot, env: Env): boolean {
  return Boolean((bot.lock as Lock).ratings) && ratingsChannel(env) !== null;
}

function positiveInt(v: string | undefined, def: number): number {
  return v && /^[1-9]\d{0,9}$/.test(v.trim()) ? Number(v.trim()) : def;
}
export function ratingCaps(env: Env) {
  return { perSessionPerMin: positiveInt(env.CM_RATINGS_PER_SESSION_MIN, DEFAULT_RATING_CAPS.perSessionPerMin), dailyCap: positiveInt(env.CM_RATINGS_DAILY_CAP, DEFAULT_RATING_CAPS.dailyCap) };
}

export type RatingLimiter = ReturnType<typeof ratingLimiter>;
/** The rating's own cap: at most perSessionPerMin ratings per session in a sliding minute, dailyCap per UTC day for the app. */
export function ratingLimiter(caps: { perSessionPerMin: number; dailyCap: number } = DEFAULT_RATING_CAPS) {
  const recent = new Map<string, number[]>();
  let day = '';
  let taken = 0;
  return {
    caps,
    take(sessionId: string, now: number): 'rating_limited' | 'rating_daily_cap' | null {
      const today = new Date(now).toISOString().slice(0, 10);
      if (today !== day) { day = today; taken = 0; }
      if (taken >= caps.dailyCap) return 'rating_daily_cap';
      const ts = (recent.get(sessionId) ?? []).filter((t) => t > now - 60_000);
      if (ts.length >= caps.perSessionPerMin) { recent.set(sessionId, ts); return 'rating_limited'; }
      ts.push(now);
      recent.delete(sessionId);
      recent.set(sessionId, ts);
      if (recent.size > 10_000) recent.delete(recent.keys().next().value!);
      taken++;
      return null;
    },
  };
}

/** The comment as typed, control characters removed (line breaks and tabs kept), or null when it is not text or too long. */
export function cleanComment(v: unknown): string | null {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g, '');
  if ([...s].length > MAX_COMMENT) return null;
  return s.trim() ? s : '';
}

export type RatedTurn = { index: number; question: string; answer: string; language: string };

/**
 * The rated assistant message as the session transcript holds it: turn `m-<n>` (n > 0, the welcome is never rated), its
 * text joined with the assistant turns that continued the same message (after a gesture) up to the next user turn, and
 * the user turn before it as stored (redacted; a private-text turn as its placeholder, as the model saw it).
 */
export function ratedTurn(store: SessionStore, messageId: string): RatedTurn | null {
  const m = MESSAGE_ID.exec(messageId);
  const turns = store.transcript?.turns ?? [];
  const index = m ? Number(m[1]) : -1;
  if (index < 1 || turns[index]?.role !== 'assistant') return null;
  const answer: string[] = [];
  for (let i = index; i < turns.length && turns[i].role !== 'user'; i++) if (turns[i].role === 'assistant' && turns[i].text) answer.push(String(turns[i].text));
  let question = '';
  for (let i = index - 1; i > 0; i--) if (turns[i].role === 'user') { question = store.hiddenTurns.get(i) ?? String(turns[i].text ?? ''); break; }
  return { index, question, answer: answer.join(' '), language: String(turns[index].language ?? store.transcript!.session.language) };
}

/** A fenced block that the text cannot close (a fence longer than any backtick run in it): shown as typed, no markdown, no mention. */
function fenced(text: string): string {
  const run = Math.max(0, ...[...text.matchAll(/`+/g)].map((x) => x[0].length));
  const f = '`'.repeat(Math.max(3, run + 1));
  return `${f}text\n${text}\n${f}`;
}
const oneLine = (s: string, n: number) => { const c = [...s.replace(/\s+/g, ' ').trim()]; return c.length > n ? `${c.slice(0, n - 1).join('')}…` : c.join(''); };

export type Rating = 'up' | 'down';
/** A reason's label in the bot's default language, which is what the owner reads (D-326). */
const reasonLabel = (bot: Bot, id: string) => { const x = ratingReasons(bot).find((r) => r.id === id); return x ? say(bot, x.label_ref, bot.lock.meta.defaultLanguage) : ''; };
export type RatingIssue = { title: string; body: string; labels: string[] };

/** The issue people read: no session id, no client address. */
export function ratingIssue(bot: Bot, rating: Rating, turn: RatedTurn, comment: string, now: number, reasons: string[] = []): RatingIssue {
  const thumb = rating === 'up' ? '👍' : '👎';
  const excerpt = oneLine(turn.question || turn.answer, 60);
  const time = new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const body = [
    `**Rating:** ${thumb} ${rating}`,
    `**Time (UTC):** ${time}`,
    `**Bot:** ${bot.lock.meta.id} ${bot.lock.meta.version} (lock ${bot.lockHash.slice(0, 12)})`,
    `**Language:** ${turn.language}`,
    '',
    '### Question',
    turn.question ? fenced(turn.question) : '_None: the answer followed a button._',
    '',
    '### Answer',
    fenced(turn.answer),
    '',
    ...(reasons.length ? ['### Reasons', ...reasons.map((id) => { const label = reasonLabel(bot, id); return `- \`${id}\`${label ? `: \`${oneLine(label, 120).replace(/`/g, "'")}\`` : ''}`; }), ''] : []),
    '### Comment',
    comment ? fenced(comment) : '_No comment._',
    '',
  ].join('\n');
  return { title: excerpt ? `Feedback: ${thumb} ${excerpt}` : `Feedback: ${thumb}`, body, labels: ['feedback', rating === 'up' ? 'thumbs-up' : 'thumbs-down'] };
}

/** What a send came to: ok on a 2xx answer; otherwise the channel's HTTP status, or 'network' when the request threw. */
export type RatingSend = { ok: true } | { ok: false; status: number | 'network' };

/** Send one rating. A failure carries the channel's HTTP status (or 'network'), which the log records (D-318). */
export async function deliverRating(channel: RatingsChannel, issue: RatingIssue, fetch: DeliveryFetch): Promise<RatingSend> {
  const req: { url: string; init: { method: 'POST'; headers: Record<string, string>; body: string } } = channel.kind === 'github'
    ? { url: `https://api.github.com/repos/${channel.repo}/issues`, init: { method: 'POST' as const, headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${channel.token}`, 'content-type': 'application/json', 'user-agent': 'conversation-machine-ratings', 'x-github-api-version': '2022-11-28' }, body: JSON.stringify(issue) } }
    : { url: channel.url, init: { method: 'POST' as const, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: `${issue.title}\n\n${issue.body}` }) } };
  try {
    const r = await fetch(req.url, req.init);
    return r.ok ? { ok: true } : { ok: false, status: r.status };
  } catch { return { ok: false, status: 'network' }; }
}

export type RatingAnswer = { status: number; body: { ok: boolean; code?: string } };

/**
 * One rating, after the route's checks (configuration, body cap, a started session, the client rate). Refusals store
 * nothing: an unknown message (404), a bad rating or comment (400), a message already rated (409), the rating cap (429),
 * a delivery that failed (502; the view shows the lock's failure label, and the message can be rated again).
 */
export async function handleRating(a: { bot: Bot; store: SessionStore; env: Env; fetch?: DeliveryFetch; limiter?: RatingLimiter; log?: (r: { event: string; code?: string; status?: number | 'network'; reasons?: string[] }) => void; body: Record<string, unknown>; now: number }): Promise<RatingAnswer> {
  const refuse = (status: number, code: string, upstream?: number | 'network'): RatingAnswer => {
    a.log?.(upstream === undefined ? { event: 'rating-refused', code } : { event: 'rating-refused', code, status: upstream });
    return { status, body: { ok: false, code } };
  };
  const channel = ratingsChannel(a.env);
  if (!(a.bot.lock as Lock).ratings || !channel || !a.fetch) return refuse(404, 'ratings_off');
  const rating = a.body.rating;
  if (rating !== 'up' && rating !== 'down') return refuse(400, 'rating_invalid');
  const comment = cleanComment(a.body.comment);
  if (comment === null) return refuse(400, 'comment_invalid');
  const reasons = cleanReasons(a.bot, rating, a.body.reasons);
  if (reasons === null) return refuse(400, 'reasons_invalid');
  const messageId = String(a.body.messageId ?? '');
  const turn = ratedTurn(a.store, messageId);
  if (!turn) return refuse(404, 'unknown_message');
  const rated = (a.store.rated ??= new Set());
  if (rated.has(messageId)) return refuse(409, 'already_rated');
  const capped = a.limiter?.take(a.store.id, a.now);
  if (capped) return refuse(429, capped);
  rated.add(messageId); // held while sending, so a second request for the same message is refused
  const sent = await deliverRating(channel, ratingIssue(a.bot, rating, turn, comment, a.now, reasons), a.fetch);
  // The log gets the channel's status so a refused token (401/403), a missing repository (404) or a rate limit (429)
  // can be told apart; the visitor gets the code only.
  if (!sent.ok) { rated.delete(messageId); return refuse(502, 'delivery_failed', sent.status); }
  a.log?.(reasons.length ? { event: 'rating-sent', code: rating, reasons } : { event: 'rating-sent', code: rating }); // reason ids only, never a label or the comment
  return { status: 200, body: { ok: true } };
}
