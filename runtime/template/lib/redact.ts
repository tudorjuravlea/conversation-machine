// redact.ts — privacy redaction of one user message (SPEC 12.2, 16.3 step 2, 16.6), before the transcript writer and
// before history assembly, so neither ever holds the raw value.
//
//   1. Field values: at an `ask` node whose slot is a privacy field (not a free-text one), a message that the lock
//      would parse into the slot (not a question, no recogniser fired, parseSlot succeeds) is that field's value: the
//      trimmed text becomes `[<field>#n]` with `{ field, span, digest }`.
//   2. Shapes: every match of a `privacy.redact_shapes` shape (default email and phone) of the language's profile,
//      outside a field value, becomes `[<shape>#n]` with `{ shape, span, digest }`. Matching is the engine's
//      shapeMatches (shapes.mjs): full-width forms and obfuscated addresses included, the same matcher G2 uses.
// Spans are offsets in the redacted text; the digest is sha256 of the match-folded value (SPEC 12.2). Raw values go
// only to the session vault (server memory), so the adapter and the commit can use them.
import { loadProfile, matchFold, lastIsQuestion } from '@engine/text.mjs';
import { sha256 } from '@engine/canonical.mjs';
import { parseSlot } from '@engine/slots.mjs';
import { recogniseAll } from '@engine/recognise.mjs';
import { shapeMatches } from '@engine/shapes.mjs';
import { nodeAt } from '@engine/policy.mjs';
import type { SessionStore } from '@/agent/data';
import type { Lock } from './bot';

export type Redaction = { field?: string; shape?: string; span: [number, number]; digest: string };

function placeholder(store: SessionStore, name: string, raw: string): string {
  for (const [ph, v] of store.vault) if (v === raw && ph.startsWith(`[${name}#`)) return ph;
  store.counters[`ph:${name}`] = (store.counters[`ph:${name}`] ?? 0) + 1;
  const ph = `[${name}#${store.counters[`ph:${name}`]}]`;
  store.vault.set(ph, raw);
  return ph;
}

/** The privacy field a message in `state` fills, when the lock would parse it into the slot. */
function fieldCapture(lock: Lock, store: SessionStore, text: string, lang: string): { field: string; start: number; end: number } | null {
  let state = store.ctx.state;
  const at0 = nodeAt(lock, state);
  if (at0 && at0.node.kind === 'end') state = 'free';
  const at = nodeAt(lock, state);
  if (!at || at.node.kind !== 'ask') return null;
  const slot = lock.slots.find((s: { id: string }) => s.id === at.node.slot);
  if (!slot?.privacy_ref) return null;
  // A free-text field (the anonymous feedback, 16.9) is stored shape-redacted, not as one placeholder (D-063): its
  // words are what the card quotes back; it stays out of the model history instead (handle-turn.ts hiddenTurns).
  if (lock.privacy.fields.find((f: { id: string }) => f.id === slot.privacy_ref)?.kind === 'free_text') return null;
  const profile = loadProfile(lang);
  if (recogniseAll(lock, text, lang, store.ctx.switches).length || (profile && lastIsQuestion(text, profile))) return null;
  const r = parseSlot(lock, slot.id, text, { language: lang, lastResults: store.ctx.lastResults } as never);
  if (!r.ok) return null;
  const start = text.length - text.trimStart().length;
  return { field: slot.privacy_ref, start, end: start + text.trim().length };
}

export function redactUserText(lock: Lock, store: SessionStore, raw: string, lang: string, observe?: (raw: string) => void): { text: string; redacted: Redaction[] } {
  const hits: { name: string; kind: 'field' | 'shape'; start: number; end: number }[] = [];
  const f = fieldCapture(lock, store, raw, lang);
  if (f) hits.push({ name: f.field, kind: 'field', start: f.start, end: f.end });
  const profile = loadProfile(lang);
  const shapes: string[] = lock.privacy.redact_shapes ?? ['email', 'phone'];
  for (const m of shapeMatches(raw, profile, shapes) as { shape: string; start: number; end: number }[]) {
    if (hits.some((h) => m.start < h.end && m.end > h.start)) continue;
    hits.push({ name: m.shape, kind: 'shape', start: m.start, end: m.end });
  }
  // 3. A value already redacted earlier in the session, typed again anywhere (a name inside a later sentence), is
  //    redacted again with its field or shape, so it never reaches the model or the transcript (CM-REPLAY-009).
  for (const [ph, value] of store.vault) {
    const name = /^\[([^#\]]+)#/.exec(ph)?.[1];
    if (!name || !value.trim()) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu');
    for (const m of raw.matchAll(re)) {
      const a = m.index!;
      const b = a + m[0].length;
      if (hits.some((h) => a < h.end && b > h.start)) continue;
      const isField = lock.privacy.fields.some((f: { id: string }) => f.id === name);
      hits.push({ name, kind: isField ? 'field' : 'shape', start: a, end: b });
    }
  }
  hits.sort((x, y) => x.start - y.start);
  let out = '';
  let at = 0;
  const redacted: Redaction[] = [];
  for (const h of hits) {
    const value = raw.slice(h.start, h.end);
    observe?.(value);
    const ph = placeholder(store, h.name, value);
    out += raw.slice(at, h.start);
    const span: [number, number] = [out.length, out.length + ph.length];
    out += ph;
    at = h.end;
    redacted.push({ ...(h.kind === 'field' ? { field: h.name } : { shape: h.name }), span, digest: sha256(matchFold(value)) });
  }
  out += raw.slice(at);
  return { text: out, redacted };
}
