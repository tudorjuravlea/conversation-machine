'use client';
// Rating.tsx — the per-answer rating under an assistant message (PLAN step 63, D-317; docs/components/ratings.md).
// Two icon buttons named by the lock's labels (thumbs up, thumbs down); a tap opens a small box under the message: a
// comment field (its placeholder is also its accessible name), one helper line, send and cancel. Sending with an empty
// comment is allowed. Once sent, both thumbs are disabled and a short thanks is announced; a failed send shows the
// lock's failure line and keeps the box for another try. One rating per message. Nothing is sent on mount: the only
// request is the send button's. D-326: after a thumbs-down only, the lock's closed list of reasons shows as toggle chips
// (aria-pressed, several may be on) above the comment field; a thumbs-up shows none and sends none. The state is a pure reducer (ratingStep) so tests render every state on the server.
import { useEffect, useReducer, useRef, type Ref } from 'react';
import type { RatingLabels } from '@/lib/ratings';

export type Thumb = 'up' | 'down';
export type RatingState = { phase: 'idle' | 'open' | 'sending' | 'sent' | 'failed'; chosen: Thumb | null; comment: string; reasons: string[] };
export type RatingEvent = { type: 'tap'; thumb: Thumb } | { type: 'type'; text: string } | { type: 'reason'; id: string } | { type: 'cancel' } | { type: 'send' } | { type: 'done'; ok: boolean };

export const RATING_START: RatingState = { phase: 'idle', chosen: null, comment: '', reasons: [] };
/** The comment cap the server holds too (lib/ratings.ts MAX_COMMENT). */
export const COMMENT_MAX = 1000;
/** Only assistant messages the server wrote as transcript turns carry `m-<turn>`; the welcome is m-0 and is never rated. */
export const ratable = (id: string) => /^m-([1-9]\d{0,5})$/.test(id);

/** The request body of a send (D-326): `reasons` only after a thumbs-down with at least one chip on. */
export function ratingBody(sessionId: string, messageId: string, s: RatingState & { chosen: Thumb }) {
  return { sessionId, messageId, rating: s.chosen, comment: s.comment, ...(s.chosen === 'down' && s.reasons.length ? { reasons: s.reasons } : {}) };
}

/** The one request of a send (E67 M13): POST the body to the rating route; true only for a 2xx answer, false on any failure. */
export async function sendRating(sessionId: string, messageId: string, s: RatingState & { chosen: Thumb }): Promise<boolean> {
  try {
    const res = await fetch('/api/rating', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ratingBody(sessionId, messageId, s)) });
    return res.ok;
  } catch { return false; }
}

export function ratingStep(s: RatingState, e: RatingEvent): RatingState {
  if (s.phase === 'sent') return s; // locked: one rating per message
  switch (e.type) {
    // Reasons belong to a thumbs-down only (D-326): a tap on the other thumb clears them.
    case 'tap': return s.phase === 'sending' ? s : { ...s, phase: 'open', chosen: e.thumb, reasons: e.thumb === 'down' ? s.reasons : [] };
    case 'reason': return (s.phase === 'open' || s.phase === 'failed') && s.chosen === 'down' ? { ...s, reasons: s.reasons.includes(e.id) ? s.reasons.filter((x) => x !== e.id) : [...s.reasons, e.id] } : s;
    case 'type': return s.phase === 'open' || s.phase === 'failed' ? { ...s, comment: e.text } : s;
    case 'cancel': return s.phase === 'sending' ? s : { ...RATING_START };
    case 'send': return (s.phase === 'open' || s.phase === 'failed') && s.chosen ? { ...s, phase: 'sending' } : s;
    case 'done': return s.phase === 'sending' ? { ...s, phase: e.ok ? 'sent' : 'failed' } : s;
  }
}

const Icon = () => (
  <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3Zm0 0 4-8a3 3 0 0 1 3 3v4h5.5a2 2 0 0 1 2 2.3l-1.4 8a2 2 0 0 1-2 1.7H7" />
  </svg>
);

/** The rating as markup, for one state. `on` receives the user's events; the box id ties each thumb to the box it opens. */
export function RatingView({ messageId, labels, state, on, fieldRef, rootRef }: { messageId: string; labels: RatingLabels; state: RatingState; on: (e: RatingEvent) => void; fieldRef?: Ref<HTMLTextAreaElement>; rootRef?: Ref<HTMLDivElement> }) {
  const box = `rating-${messageId}`;
  const locked = state.phase === 'sent' || state.phase === 'sending';
  const open = state.phase === 'open' || state.phase === 'sending' || state.phase === 'failed';
  const thumb = (t: Thumb) => (
    <button type="button" id={`${box}-${t}`} className={`thumb ${t}`} aria-label={t === 'up' ? labels.up : labels.down} aria-pressed={state.chosen === t}
      aria-expanded={open && state.chosen === t} aria-controls={box} disabled={locked} onClick={() => on({ type: 'tap', thumb: t })}>
      <Icon />
    </button>
  );
  return (
    <div className="rating" ref={rootRef}>
      <div className="thumbs">{thumb('up')}{thumb('down')}</div>
      {open ? (
        <div className="rating-box" id={box}>
          {state.chosen === 'down' && labels.reasons?.length ? (
            <div className="rating-reasons" role="group" aria-labelledby={`${box}-down`}>
              {labels.reasons.map((r) => (
                <button key={r.id} type="button" className="chip" aria-pressed={state.reasons.includes(r.id)} disabled={state.phase === 'sending'} onClick={() => on({ type: 'reason', id: r.id })}>{r.label}</button>
              ))}
            </div>
          ) : null}
          <textarea ref={fieldRef} aria-label={labels.placeholder} placeholder={labels.placeholder} aria-describedby={`${box}-help`} maxLength={COMMENT_MAX}
            rows={3} value={state.comment} disabled={state.phase === 'sending'} onChange={(e) => on({ type: 'type', text: e.target.value })} />
          <p className="rating-help" id={`${box}-help`}>{labels.helper}</p>
          {state.phase === 'failed' ? <p className="error" role="alert">{labels.failure}</p> : null}
          <div className="rating-actions">
            <button type="button" className="primary" disabled={state.phase === 'sending'} onClick={() => on({ type: 'send' })}>{labels.send}</button>
            <button type="button" disabled={state.phase === 'sending'} onClick={() => on({ type: 'cancel' })}>{labels.cancel}</button>
          </div>
        </div>
      ) : null}
      {state.phase === 'sent' ? <p className="rating-thanks" role="status">{labels.thanks}</p> : null}
    </div>
  );
}

/** The element focus moves to on a render, or null (E67 M14: pure, so it is tested without a DOM). When the box has just
 * opened: the first reason chip (after a thumbs-down with reasons; they come first in the box), else the comment field.
 * When it has just closed by a cancel: the thumb that opened it. */
export type Focusable = { focus(): void };
export type FocusRoot = { querySelector(selector: string): Focusable | null };
export function ratingFocus(open: boolean, wasOpen: boolean, phase: RatingState['phase'], last: Thumb, root: FocusRoot | null, field: Focusable | null): Focusable | null {
  if (open && !wasOpen) return root?.querySelector('.rating-reasons .chip') ?? field;
  if (!open && wasOpen && phase === 'idle') return root?.querySelector(`.thumb.${last}`) ?? null;
  return null;
}

/** One message's rating: the reducer, the comment field's focus when the box opens, and the one request, on send. */
export function RatingBar({ sessionId, messageId, labels }: { sessionId: string; messageId: string; labels: RatingLabels }) {
  const [state, dispatch] = useReducer(ratingStep, RATING_START);
  const field = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const last = useRef<Thumb>('up');
  const wasOpen = useRef(false);
  const open = state.phase === 'open' || state.phase === 'sending' || state.phase === 'failed';
  // Keyboard users land in the first reason chip (when the lock has reasons and the thumb is down) or the comment field when the box opens, and back on their thumb when they cancel.
  useEffect(() => {
    const box = root.current;
    ratingFocus(open, wasOpen.current, state.phase, last.current, box && { querySelector: (s) => box.querySelector<HTMLElement>(s) }, field.current)?.focus();
    wasOpen.current = open;
  }, [open, state.phase]);
  const on = async (e: RatingEvent) => {
    if (e.type === 'tap') last.current = e.thumb;
    dispatch(e);
    if (e.type !== 'send' || !state.chosen || !(state.phase === 'open' || state.phase === 'failed')) return;
    dispatch({ type: 'done', ok: await sendRating(sessionId, messageId, { ...state, chosen: state.chosen }) });
  };
  return <RatingView messageId={messageId} labels={labels} state={state} on={on} fieldRef={field} rootRef={root} />;
}
