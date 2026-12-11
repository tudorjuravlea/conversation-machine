// option_chips — a small set of choices (SPEC 14.1). `select` sends the option id.
import { type WidgetProps, roleOf, str, rows, deadAction } from './types';

export function OptionChips({ w, disabled, retired, onAction }: WidgetProps) {
  const select = w.actions.find((a) => a.id === 'select');
  return (
    <div className="widget chips" role={roleOf(w.a11y.role)} aria-label={w.a11y.label}>
      {str(w.props.lead) ? <p className="lead">{str(w.props.lead)}</p> : null}
      <div className="row">
        {rows(w.props.options).map((o) => (
          <button key={str(o.id)} type="button" className="chip" disabled={!select || deadAction({ disabled, retired }, select)} onClick={() => select && onAction(w, select, { id: str(o.id) })}>
            {str(o.label)}
          </button>
        ))}
      </div>
    </div>
  );
}
