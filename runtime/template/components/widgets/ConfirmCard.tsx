// confirm_card — read back and confirm a commitment (SPEC 14.1). The summary is bound, or (1.4.0) a `quote` from the
// session: the anonymous feedback card quotes the stored, redacted feedback verbatim (16.9, D-062). Each action is a
// button; an action whose payload needs a typed value (the named feedback send's `name`) first opens a one-field input
// on the card, and only that typed value is sent. Nothing fires on mount, on a timer or while streaming.
'use client';
import { useState } from 'react';
import { type WidgetProps, roleOf, rowLabel, str, deadAction } from './types';

export function ConfirmCard({ w, disabled, retired, onAction }: WidgetProps) {
  const summary = (w.props.summary && typeof w.props.summary === 'object' ? w.props.summary : {}) as Record<string, unknown>;
  const [naming, setNaming] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const asking = naming ? w.actions.find((a) => a.id === naming) : undefined;
  return (
    <section className="widget card" role={roleOf(w.a11y.role)} aria-label={w.a11y.label}>
      <h3 className="card-title">{w.a11y.label}</h3>
      {str(w.props.lead) ? <p className="lead">{str(w.props.lead)}</p> : null}
      {str(w.props.quote) ? <blockquote className="quote">{str(w.props.quote)}</blockquote> : null}
      {Object.keys(summary).length ? (
        <dl className="summary">
          {Object.entries(summary).map(([k, v]) => (
            <div key={k}><dt>{rowLabel(k)}</dt><dd>{str(v)}</dd></div>
          ))}
        </dl>
      ) : null}
      {asking ? (
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (value.trim()) onAction(w, asking, { [asking.fields![0]]: value.trim() }); }}>
          <label className="field">
            <span>{str(w.props.name_label) || asking.label}</span>
            <input value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" maxLength={80} disabled={retired} />
          </label>
          <button type="submit" className="primary" disabled={deadAction({ disabled, retired }, asking) || !value.trim()}>{asking.label}</button>
        </form>
      ) : null}
      <div className="row">
        {w.actions.map((a) => (
          <button key={a.id} type="button" className={a.kind === 'commit' ? 'primary' : 'secondary'} disabled={deadAction({ disabled, retired }, a)}
            onClick={() => (a.fields?.length ? setNaming(a.id) : onAction(w, a, {}))}>{a.label}</button>
        ))}
      </div>
    </section>
  );
}
