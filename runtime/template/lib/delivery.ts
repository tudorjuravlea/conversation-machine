// delivery.ts — sending a hand-off to people, with fallback (SPEC 6.4.17; 1.5.0, D-069).
//
// deliverHandoff({ lock, channelId, message, env, fetch }) tries the channels of channelChain(lock, channelId) in order
// (the trigger's channel, then each `fallback`) and stops at the first that delivers:
//   - a channel is unconfigured when it names no `env`, its environment variable is unset, or (email) the provider
//     settings are missing; it is skipped;
//   - a channel fails when the request throws or answers with a status outside 2xx; the next one is tried;
//   - `slack_webhook`: POST {"text": message} as JSON to the URL in the channel's env variable (an https URL);
//   - `email`: POST {"from", "to": [address], "subject", "text"} as JSON to CM_EMAIL_API_URL (https) with
//     "Authorization: Bearer <key>", the key in the channel's env variable and the sender in CM_EMAIL_FROM. This is
//     the shape of common transactional e-mail HTTP APIs; another provider means changing emailRequest() only.
// A chain in which no channel names an `env` is not sent by the runtime at all (`live: false`): the DataAdapter's
// commit is the record, as before 1.5.0. Secrets come only from `env`, never from the lock (CM-LOCK-041), and never
// reach the transcript or the log: the result names channel ids and outcomes only.
import { channelChain } from '@engine/policy.mjs';

export type DeliveryEnv = Record<string, string | undefined>;
export type DeliveryFetch = (url: string, init: { method: 'POST'; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number }>;
export type Attempt = { channel: string; outcome: 'unconfigured' | 'failed' | 'ok' };
export type Delivery = { live: boolean; delivered: string | null; attempts: Attempt[] };
export type HandoffMessage = { subject: string; text: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Lockish = any;
type Channel = { id: string; kind: string; address: string; env?: string };

const https = (v: string | undefined): v is string => typeof v === 'string' && /^https:\/\/[^\s]+$/.test(v);

function slackRequest(c: Channel, env: DeliveryEnv, m: HandoffMessage) {
  const url = c.env ? env[c.env] : undefined;
  if (!https(url)) return null;
  return { url, init: { method: 'POST' as const, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: `${m.subject}\n\n${m.text}` }) } };
}

function emailRequest(c: Channel, env: DeliveryEnv, m: HandoffMessage) {
  const key = c.env ? env[c.env] : undefined;
  const api = env.CM_EMAIL_API_URL;
  const from = env.CM_EMAIL_FROM;
  if (!key || !https(api) || !from) return null;
  return { url: api, init: { method: 'POST' as const, headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ from, to: [c.address], subject: m.subject, text: m.text }) } };
}

/**
 * Whether a hand-off can reach people (D-303): true when no channel names an `env` (the DataAdapter's commit is the
 * record, nothing is sent), or when at least one channel of the lock's escalation channels is configured. A hand-off
 * card is offered to the model only when this is true, so a deployment with no configured channel never shows a form
 * whose sending would fail.
 */
export function handoffDeliverable(lock: Lockish, env: DeliveryEnv): boolean {
  const channels = (lock.escalation?.channels ?? []) as Channel[];
  if (!channels.some((c) => c.env)) return true;
  const probe = { subject: '', text: '' };
  return channels.some((c) => (c.kind === 'slack_webhook' ? slackRequest(c, env, probe) : c.kind === 'email' ? emailRequest(c, env, probe) : null) !== null);
}

export async function deliverHandoff(a: { lock: Lockish; channelId: string; message: HandoffMessage; env: DeliveryEnv; fetch?: DeliveryFetch }): Promise<Delivery> {
  const chain = channelChain(a.lock, a.channelId) as Channel[];
  if (!chain.some((c) => c.env)) return { live: false, delivered: null, attempts: [] };
  const attempts: Attempt[] = [];
  for (const c of chain) {
    const req = !a.fetch ? null : c.kind === 'slack_webhook' ? slackRequest(c, a.env, a.message) : c.kind === 'email' ? emailRequest(c, a.env, a.message) : null;
    if (!req) { attempts.push({ channel: c.id, outcome: 'unconfigured' }); continue; }
    try {
      const r = await a.fetch!(req.url, req.init);
      if (r.ok) { attempts.push({ channel: c.id, outcome: 'ok' }); return { live: true, delivered: c.id, attempts }; }
      attempts.push({ channel: c.id, outcome: 'failed' });
    } catch {
      attempts.push({ channel: c.id, outcome: 'failed' });
    }
  }
  return { live: true, delivered: null, attempts };
}

/**
 * The hand-off as people read it: the payload the transcript records, with the quoted turns' stored (redacted) text
 * and the contact as typed (server memory only, never logged). Labels are plain English for the receiving team.
 */
export function handoffMessage(lock: Lockish, p: Record<string, unknown>, extra: { quotes: string[]; contact?: Record<string, string> }): HandoffMessage {
  const lines: string[] = [];
  const kv = (k: string, v: unknown) => { if (v !== undefined && v !== null && v !== '') lines.push(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`); };
  kv('Intent', p.intent);
  kv('Reason', p.reason);
  kv('Language', p.language);
  for (const c of lock.escalation?.payload?.context ?? []) kv(c.id, p[c.id]);
  const brief = p.brief as { structured?: { intents?: string[]; unresolved?: Record<string, unknown>[] }; summary?: string } | undefined;
  if (brief?.structured?.intents?.length) kv('Topics', brief.structured.intents.join(', '));
  for (const u of brief?.structured?.unresolved ?? []) kv('Open', [u.intent ?? u.fact ?? u.trigger, u.reason, u.code].filter(Boolean).join(' · '));
  kv('AI summary', brief?.summary);
  for (const q of extra.quotes) lines.push(`Quote: "${q}"`);
  for (const [field, v] of Object.entries(extra.contact ?? {})) kv(`Contact (${field})`, v);
  return { subject: `${String(lock.meta?.name ?? 'Assistant')}: a question for a person`, text: lines.join('\n') };
}
