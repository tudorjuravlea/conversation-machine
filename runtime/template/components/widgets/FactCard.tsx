// fact_card — facts from facts_lookup (SPEC 14.1): the bound rows, and an optional figure-free note. No actions.
import { type WidgetProps, roleOf, str, rows } from './types';

export function FactCard({ w }: WidgetProps) {
  const list = Object.entries(w.props).find(([, v]) => Array.isArray(v))?.[1];
  return (
    <section className="widget card" role={roleOf(w.a11y.role)} aria-label={w.a11y.label}>
      <h3 className="card-title">{w.a11y.label}</h3>
      <ul className="facts">
        {rows(list).map((r) => <li key={str(r.id)}>{str(r.text)}</li>)}
      </ul>
      {str(w.props.note) ? <p className="note">{str(w.props.note)}</p> : null}
    </section>
  );
}
