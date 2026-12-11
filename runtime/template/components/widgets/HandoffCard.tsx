// handoff_card — offer or confirm a hand-off (SPEC 14.1): the lead and the channel come from the lock; `send` is a
// gesture-only commit, `dismiss` closes the offer. 1.4.0 (6.4.17): the card shows the brief the organisers get: the
// structured part (session), the AI summary under its approved label with a tick the user may clear, the quotes it
// offers (each unticked), and an optional contact input with its purpose line. Send carries only the choices
// (`include_summary`, `quotes`, `contact`); the server builds what is sent from what it rendered.
// 1.5.0: the contact step (D-068) draws the bot's ask line as an assistant bubble and each field (name, email, ...) as
// an input inside the user's own outgoing bubble (right-aligned, user bubble colour, a small label above the
// placeholder), both optional; Send carries `contact: { <field id>: text }` for the fields typed. With a summary that
// cannot be removed (D-070) the card shows the summary with the approved notice and no tick.
'use client';
import { useState } from 'react';
import { type WidgetProps, roleOf, str, rows, deadAction } from './types';

export function HandoffCard({ w, disabled, retired, onAction }: WidgetProps) {
  const [withSummary, setWithSummary] = useState(true);
  const [quotes, setQuotes] = useState<number[]>([]);
  const [contact, setContact] = useState('');
  const [typed, setTyped] = useState<Record<string, string>>({});
  const step = w.inputs?.contactStep;
  const notice = str(w.props.summary_notice);
  const brief = (w.props.brief && typeof w.props.brief === 'object' ? w.props.brief : null) as { intents?: unknown[]; unresolved?: Record<string, unknown>[] } | null;
  const offers = rows(w.props.quote_options);
  const summary = str(w.props.summary);
  const stepContact = Object.fromEntries(Object.entries(typed).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
  const payload = (kind: string): Record<string, unknown> => (kind !== 'commit' || (!brief && !offers.length && !summary && !w.inputs?.contact && !step) ? {} : {
    ...(summary && !notice ? { include_summary: withSummary } : {}), quotes, ...(contact.trim() ? { contact: contact.trim() } : {}),
    ...(Object.keys(stepContact).length ? { contact: stepContact } : {}),
  });
  return (
    <section className="widget card" role={roleOf(w.a11y.role)} aria-label={w.a11y.label}>
      <h3 className="card-title">{w.a11y.label}</h3>
      {str(w.props.lead) ? <p className="lead">{str(w.props.lead)}</p> : null}
      {str(w.props.channel) ? <p className="meta">{str(w.props.channel)}</p> : null}
      {brief ? (
        <ul className="brief meta">
          {(brief.intents ?? []).map((i) => <li key={`i-${str(i)}`}>{str(i)}</li>)}
          {(brief.unresolved ?? []).map((u, k) => <li key={`u-${k}`}>{[str(u.intent ?? u.fact ?? u.trigger), str(u.reason), str(u.code)].filter(Boolean).join(' · ')}</li>)}
        </ul>
      ) : null}
      {summary && notice ? (
        <div className="field">
          <p className="meta">{notice}</p>
          <p><strong>{str(w.props.summary_label)}</strong> {summary}</p>
        </div>
      ) : summary ? (
        <label className="field check">
          <input type="checkbox" disabled={retired} checked={withSummary} onChange={(e) => setWithSummary(e.target.checked)} />
          <span><strong>{str(w.props.summary_label)}</strong> {summary}</span>
        </label>
      ) : null}
      {offers.map((q) => {
        const turn = Number(q.turn);
        return (
          <label key={turn} className="field check">
            <input type="checkbox" disabled={retired} checked={quotes.includes(turn)} onChange={(e) => setQuotes((qs) => (e.target.checked ? [...qs, turn] : qs.filter((x) => x !== turn)))} />
            <q>{str(q.text)}</q>
          </label>
        );
      })}
      {w.inputs?.contact ? (
        <label className="field">
          <span>{w.inputs.contact.label}</span>
          <input type={w.inputs.contact.kind === 'email' ? 'email' : 'tel'} value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="off" maxLength={254} disabled={retired} />
        </label>
      ) : null}
      {step ? (
        <div className="contact-step">
          <p className="bubble ask">{step.ask}</p>
          {step.fields.map((f) => {
            const id = `${w.instanceId}-${f.id}`;
            return (
              <div key={f.id} className="reply-bubble">
                <label htmlFor={id}>{f.label}</label>
                <input id={id} type={f.kind === 'email' ? 'email' : f.kind === 'phone' ? 'tel' : 'text'} placeholder={f.placeholder}
                  autoComplete={f.kind === 'email' ? 'email' : f.kind === 'phone' ? 'tel' : 'name'} maxLength={254} disabled={retired} value={typed[f.id] ?? ''}
                  aria-describedby={step.notes.length ? `${w.instanceId}-contact-notes` : undefined}
                  onChange={(e) => setTyped((t) => ({ ...t, [f.id]: e.target.value }))} />
              </div>
            );
          })}
          {step.notes.length ? <p id={`${w.instanceId}-contact-notes`} className="meta">{step.notes.join(' ')}</p> : null}
        </div>
      ) : null}
      <div className="row">
        {w.actions.map((a) => (
          <button key={a.id} type="button" className={a.kind === 'commit' ? 'primary' : 'secondary'} disabled={deadAction({ disabled, retired }, a)} onClick={() => onAction(w, a, payload(a.kind))}>{a.label}</button>
        ))}
      </div>
    </section>
  );
}
