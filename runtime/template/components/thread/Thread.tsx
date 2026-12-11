'use client';
// Thread.tsx — the conversation view (SPEC 16.2): useChat over /api/chat, a language selector (the only
// client-selectable value), send, and the afterGesture request after every gesture. Assistant text is folded again at
// render (layer 3, SPEC 16.5) and rendered as plain text, never as markdown, so nothing is auto-linked; the one exception
// is a closed `**…**` pair in assistant text, drawn bold (D-319).
// The request carries only the newest message (SPEC 16.2): the server holds the conversation.
// Accessibility (M3-EVAL E3-14): the log is not a live region; one polite status line announces the newest finished
// assistant message. Every utterance carries the language it was written in (message metadata `lang`). An error, a
// refused gesture included, shows a visible alert with a retry, and a refused widget stays usable. A limit error (the
// lock has no `limit.reached` line, or a bare 429) shows the limit label instead, with no retry.
// Per-answer ratings (D-317; Rating.tsx): only with `ratings` (the page passes them when the lock opts in and a channel
// is configured), under every finished assistant message the server wrote as a turn, except the welcome (turn 0).
// A card whose decision moved on (D-325, GI-50): an earlier widget of the same component as a later one, if it carries a
// commit, select or dismiss action has those controls disabled (not `inert`: its content stays readable to assistive
// technology, and a link-out on the same card stays live); client only, the server still refuses any stale token. The
// optional approved line `label.superseded` is a plain note linking to the newer card. A part still streaming in the
// newest message when the turn is over draws nothing (GI-51; phaseOf).
import { Fragment, useMemo, useState, type FormEvent } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { displayFold, stripEmoji } from '@engine/fold.mjs';
import { ComponentSlot, phaseOf, type Phase } from '../widgets/ComponentSlot';
import { DECIDES, offersDecision, type WidgetAction, type WidgetModel } from '../widgets/types';
import type { RatingLabels } from '@/lib/ratings';
import { RatingBar, ratable } from './Rating';

export type Style = { emoji: string; folds: { find: string[]; replace: string }[] };
export type ThreadProps = {
  sessionId: string;
  initial: UIMessage;
  languages: string[];
  language: string;
  /** Each language's own name for the selector ("English", "Español"); the code when missing. */
  languageNames?: Record<string, string>;
  /** Show the language selector (default true). A bot that replies in the visitor's language (match_user) hides it (D-311). */
  languageSelector?: boolean;
  styles: Record<string, Style>;
  labels: { title: string; input: string; send: string; language: string; you: string; assistant: string; error: string; retry: string; limited?: string; limitedBy?: Record<string, string> };
  /** Per-answer rating labels per language (D-317); absent: no ratings. */
  ratings?: Record<string, RatingLabels>;
  /** The approved `label.superseded` line per language (D-325); absent: a retired card has no note. */
  superseded?: Record<string, string>;
};

/**
 * Instance id of an earlier card -> instance id of the newest card of the same component (D-325). Same component id
 * only: a second instance of a component (another record, a reshown confirmation) asks the same question again, so the
 * client retires the older one; the server's own refusal of a stale token is unchanged (SPEC 14.5). A card the visitor
 * already used is covered too: it is decided, and the note still points to where the thread moved on. Only a card with output that still offers a decision
 * (offersDecision: a deciding action, and an item to pick on a list) counts as newer.
 */
export function supersededBy(messages: UIMessage[]): Map<string, string> {
  const all: WidgetModel[] = [];
  for (const m of messages) for (const p of (m.parts ?? []) as Part[]) if (p.type === 'data-ui' && p.data) all.push(p.data);
  const newest = new Map<string, number>();
  all.forEach((w, i) => { if (offersDecision(w)) newest.set(w.component, i); });
  const out = new Map<string, string>();
  all.forEach((w, i) => {
    const at = newest.get(w.component);
    if (at !== undefined && at > i && w.actions.some((a) => DECIDES.has(a.kind))) out.set(w.instanceId, all[at].instanceId);
  });
  return out;
}

/** A limited request (lib/limits.ts LIMIT_CODES, or a bare 429): the view shows its limit label with no retry, since a
 *  retry would only spend the rate again (M6-EVAL E6-20). */
/** The label for one limit error (D-309): the line for its cause when the page has one (a bare 429 is the rate), else `limited`. */
export function limitLabel(labels: { limited?: string; limitedBy?: Record<string, string> }, message: string | undefined): string | undefined {
  const m = String(message ?? '').trim();
  return labels.limitedBy?.[m === 'too many requests' ? 'rate_limited' : m] || labels.limited;
}

export function isLimitError(message: string | undefined): boolean {
  const m = String(message ?? '').trim();
  return m === 'rate_limited' || m === 'session_cap' || m === 'daily_cap' || m === 'model_limit' || m === 'too many requests';
}

/** A closed `**…**` pair in model text: no space just inside either marker, no line break, no nested markers (D-319). */
const BOLD = /\*\*(?=\S)([^*\n]*?\S)\*\*/g;

/**
 * Assistant text as runs: plain strings, and `{ bold }` for each closed `**…**` pair (D-319). Models write Markdown bold
 * even when asked not to; drawn as typed it showed raw asterisks. Bold is the only mark read: anything else (links,
 * headings, lists, a lone `**`) stays as typed, so nothing is auto-linked.
 */
export function boldRuns(text: string): (string | { bold: string })[] {
  const out: (string | { bold: string })[] = [];
  let at = 0;
  for (const m of text.matchAll(BOLD)) {
    if (m.index! > at) out.push(text.slice(at, m.index));
    out.push({ bold: m[1] });
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** Text with each closed `**…**` pair's markers removed, for the status line a screen reader speaks (D-319). */
export const unbold = (text: string) => text.replace(BOLD, '$1');

/**
 * Assistant or user text: plain text (React escapes it; nothing is auto-linked). Assistant text (`bold`) draws closed
 * `**…**` pairs as <strong> (D-319); user text is shown exactly as typed.
 */
export function Utterance({ text, lang, bold = false }: { text: string; lang?: string; bold?: boolean }) {
  if (!bold) return <p className="bubble" lang={lang}>{text}</p>;
  return <p className="bubble" lang={lang}>{boldRuns(text).map((r, i) => (typeof r === 'string' ? r : <strong key={i}>{r.bold}</strong>))}</p>;
}

type Part = { type: string; text?: string; data?: WidgetModel & { toolCallId?: string | null }; state?: string; toolCallId?: string };
const langOf = (m: UIMessage, fallback: string) => ((m.metadata as { lang?: string } | undefined)?.lang ?? fallback);

/** What the status line announces: the newest assistant message's text, once it has finished streaming. */
export function announcement(messages: UIMessage[], status: string): string {
  if (status !== 'ready') return '';
  const last = [...messages].reverse().find((m) => m.role === 'assistant');
  return last ? (last.parts ?? []).filter((p) => p.type === 'text').map((p) => unbold((p as { text: string }).text)).filter(Boolean).join(' ') : '';
}

export function Thread({ sessionId, initial, languages, language: initialLanguage, languageNames = {}, languageSelector = true, styles, labels, ratings, superseded }: ThreadProps) {
  const [language, setLanguage] = useState(initialLanguage);
  const [changed, setChanged] = useState(false);
  const [input, setInput] = useState('');
  const [used, setUsed] = useState<Set<string>>(new Set());
  const [refused, setRefused] = useState(false);
  const transport = useMemo(() => new DefaultChatTransport({
    api: '/api/chat',
    prepareSendMessagesRequest: ({ messages, body }) => ({ body: { sessionId, messages: messages.slice(-1), ...(body ?? {}) } }),
  }), [sessionId]);
  const { messages, sendMessage, status, error, regenerate, clearError } = useChat({ id: sessionId, messages: [initial], transport });
  const busy = status !== 'ready' && status !== 'error';
  const fold = (lang: string, text: string) => {
    const s = styles[lang] ?? { emoji: 'keep', folds: [] };
    return displayFold(s.emoji === 'strip' ? stripEmoji(text) : text, s.folds);
  };
  const moved = useMemo(() => supersededBy(messages), [messages]);
  // The newer cards a note points to: only where the older card's language has a note (D-325); no note, no anchor.
  const noted = new Set<string>();
  for (const m of messages) for (const p of (m.parts ?? []) as Part[]) {
    const to = p.type === 'data-ui' && p.data ? moved.get(p.data.instanceId) : undefined;
    if (to && (superseded?.[langOf(m, language)] ?? superseded?.[language])) noted.add(to);
  }
  const body = () => (changed ? { language } : {});

  const onAction = async (w: WidgetModel, a: WidgetAction, payload: Record<string, unknown>) => {
    setRefused(false);
    // An item ask (1.6.0, D-307): the message the server filled for this item, sent as the visitor's own message; no
    // gesture, and the card stays usable.
    if (a.asks) {
      const text = a.asks[String(payload.item ?? '')];
      if (text && !busy) await sendMessage({ text }, { body: body() });
      return;
    }
    setUsed((u) => new Set(u).add(w.instanceId));
    let r: { ok?: boolean; continue?: boolean; url?: string } = {};
    try {
      const res = await fetch('/api/gesture', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId, token: a.token, instanceId: w.instanceId, action: a.id, payload }) });
      r = (await res.json()) as typeof r;
    } catch { r = {}; }
    if (!r.ok && !r.continue) {
      setRefused(true);
      setUsed((u) => { const n = new Set(u); n.delete(w.instanceId); return n; });
    }
    // A link-out (1.4.0): the server answers with the lock URL; it opens in a new context without opener or referrer,
    // and the card stays usable.
    if (r.ok && typeof r.url === 'string' && /^https:\/\//.test(r.url)) {
      window.open(r.url, '_blank', 'noopener,noreferrer');
      setUsed((u) => { const n = new Set(u); n.delete(w.instanceId); return n; });
    }
    if (r.continue) await sendMessage(undefined, { body: { afterGesture: true, ...body() } });
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setRefused(false);
    await sendMessage({ text }, { body: body() });
  };
  const retry = async () => {
    setRefused(false);
    if (error) { clearError(); await regenerate({ body: body() }); }
  };

  // One slot: a superseded card has its deciding controls disabled (`retired`), with its note after it; the newer card the
  // note points to is a focus target (D-325).
  const slot = (phase: Phase, w: WidgetModel | undefined, used: boolean, lang: string, key: number) => {
    const to = w ? moved.get(w.instanceId) : undefined;
    const note = to ? superseded?.[lang] ?? superseded?.[language] : undefined;
    const el = <ComponentSlot phase={phase} w={w} disabled={busy || used} retired={Boolean(to)} onAction={onAction} />;
    if (to) return <div key={key} className="superseded">{el}{note ? <p className="note"><a href={`#w-${to}`}>{note}</a></p> : null}</div>;
    if (w && noted.has(w.instanceId)) return <div key={key} id={`w-${w.instanceId}`} tabIndex={-1}>{el}</div>;
    return <Fragment key={key}>{el}</Fragment>;
  };

  return (
    <main className="chat" lang={language}>
      <header className="bar">
        <h1>{labels.title}</h1>
        {languageSelector ? (
          <label className="lang">
            <span>{labels.language}</span>
            <select value={language} onChange={(e) => { setLanguage(e.target.value); setChanged(true); }}>
              {languages.map((l) => <option key={l} value={l} lang={l}>{languageNames[l] ?? l}</option>)}
            </select>
          </label>
        ) : null}
      </header>
      <ol className="log">
        {messages.map((m, mi) => {
          const parts = (m.parts ?? []) as Part[];
          const ui = parts.filter((p) => p.type === 'data-ui').map((p) => p.data!).filter(Boolean);
          const lang = m.role === 'assistant' ? langOf(m, language) : undefined;
          const rate = m.role === 'assistant' && ratable(m.id) && !(busy && mi === messages.length - 1) ? (ratings?.[lang ?? language] ?? ratings?.[language]) : undefined;
          return (
            <li key={m.id} className={`msg ${m.role}`} lang={lang}>
              <span className="sr-only">{m.role === 'user' ? labels.you : labels.assistant}</span>
              {parts.map((p, i) => {
                if (p.type === 'text' && p.text) return <Utterance key={i} text={m.role === 'assistant' ? fold(lang ?? language, p.text) : p.text} bold={m.role === 'assistant'} />;
                if (p.type.startsWith('tool-show_')) {
                  const w = ui.find((x) => x.toolCallId === p.toolCallId);
                  return slot(phaseOf(p.state, mi === messages.length - 1 ? status : 'ready'), w, w ? used.has(w.instanceId) : true, lang ?? language, i);
                }
                if (p.type === 'data-ui' && p.data && !p.data.toolCallId) return slot('ready', p.data, used.has(p.data.instanceId), lang ?? language, i);
                return null;
              })}
              {rate ? <RatingBar key={`rate-${m.id}`} sessionId={sessionId} messageId={m.id} labels={rate} /> : null}
            </li>
          );
        })}
      </ol>
      <p className="sr-only" role="status" aria-live="polite">{announcement(messages, status)}</p>
      {error && isLimitError(error.message) && limitLabel(labels, error.message) ? (
        <p className="error" role="alert">{limitLabel(labels, error.message)}</p>
      ) : error || refused ? (
        <p className="error" role="alert">
          {labels.error} <button type="button" onClick={retry}>{labels.retry}</button>
        </p>
      ) : null}
      <form className="composer" onSubmit={submit}>
        <label htmlFor="cm-input" className="sr-only">{labels.input}</label>
        <input id="cm-input" value={input} onChange={(e) => setInput(e.target.value)} autoComplete="off" placeholder={labels.input} />
        <button type="submit" disabled={busy || !input.trim()}>{labels.send}</button>
      </form>
    </main>
  );
}
