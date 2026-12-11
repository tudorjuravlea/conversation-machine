// choice_list — pick one item of a tool result (SPEC 14.1). Items come from the bound prop; `select` sends the item id.
import { type WidgetProps, str, rows, deadAction } from './types';

export function ChoiceList({ w, disabled, retired, onAction }: WidgetProps) {
  const select = w.actions.find((a) => a.id === 'select');
  const list = Object.entries(w.props).find(([k, v]) => k !== 'lead' && Array.isArray(v))?.[1];
  return (
    <div className="widget list" aria-label={w.a11y.label}>
      {str(w.props.lead) ? <p className="lead">{str(w.props.lead)}</p> : null}
      <ul role={w.a11y.role === 'list' ? undefined : w.a11y.role}>
        {rows(list).map((item) => (
          <li key={str(item.id)}>
            <button type="button" className="item" disabled={!select || deadAction({ disabled, retired }, select)} onClick={() => select && onAction(w, select, { id: str(item.id) })}>
              <span className="item-label">{str(item.label) || str(item.id)}</span>
              {Object.entries(item).filter(([k]) => k !== 'id' && k !== 'label').map(([k, v]) => <span key={k} className="item-meta">{str(v)}</span>)}
              <span className="sr-only">{select?.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
