// Cards.tsx — the renderers of the six 1.4.0 record-fed kinds (SPEC 14.1, 14.7). Every value comes from the server's
// output: the record resolved for the session. Images are the lock's image links with their lock alt, never loaded
// with a referrer; dates and times are <time> elements carrying the canonical value; a done state is text as well as a
// mark; a link-out is a gesture button whose answer carries the URL the server resolved from the lock (the client
// never builds one). Nothing fires on mount, on a timer or while streaming.
// 1.6.0 (D-307): a calendar event row may carry an item ask, a button whose message the server filled with the event's
// title; the click sends it as the visitor's own message.
import { type WidgetProps, type WidgetModel, type WidgetAction, roleOf, str, rows, deadAction } from './types';

type Img = { url?: unknown; alt?: unknown };
type Fig = { display?: unknown; canonical?: unknown };

export function Image({ img }: { img: unknown }) {
  const i = (img && typeof img === 'object' ? img : {}) as Img;
  if (!str(i.url) || !str(i.alt)) return null;
  return <img className="card-image" src={str(i.url)} alt={str(i.alt)} referrerPolicy="no-referrer" loading="lazy" />;
}

function Time({ fig }: { fig: unknown }) {
  const f = (fig && typeof fig === 'object' ? fig : {}) as Fig;
  return str(f.display) ? <time dateTime={str(f.canonical)}>{str(f.display)}</time> : null;
}

const navigate = (w: WidgetModel): WidgetAction | undefined => w.actions.find((a) => a.kind === 'navigate');
const lead = (w: WidgetModel) => (str(w.props.lead) ? <p className="lead">{str(w.props.lead)}</p> : null);

export function ProfileCard({ w, disabled, onAction }: WidgetProps) {
  const name = str(w.props.name);
  const open = navigate(w);
  return (
    <section className="widget card" role={roleOf(w.a11y.role)} aria-label={name ? `${w.a11y.label}: ${name}` : w.a11y.label}>
      {lead(w)}
      <Image img={w.props.photo} />
      <h3 className="card-title">{name}</h3>
      {str(w.props.role) ? <p className="meta">{str(w.props.role)}</p> : null}
      {str(w.props.bio) ? <p>{str(w.props.bio)}</p> : null}
      {open && rows(w.props.links).length ? (
        <div className="row">
          {rows(w.props.links).map((l) => (
            <button key={str(l.id)} type="button" className="secondary" disabled={disabled} onClick={() => onAction(w, open, { link: str(l.id) })}>{str(l.label) || open.label}</button>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function CoverCard({ w, disabled, retired, onAction }: WidgetProps) {
  const title = str(w.props.title);
  const tags = Array.isArray(w.props.tags) ? (w.props.tags as unknown[]).map(str).filter(Boolean) : [];
  const tileLink = w.actions.find((a) => a.kind === 'navigate');
  const rest = w.actions.filter((a) => a !== tileLink);
  return (
    <section className="widget card cover" role={roleOf(w.a11y.role)} aria-label={title ? `${w.a11y.label}: ${title}` : w.a11y.label}>
      {lead(w)}
      {/* D-315: the cover's tile is its first link-out; the other actions stay below. */}
      {tileLink ? (
        <button type="button" className="cover-tile" aria-label={`${tileLink.label}: ${title}`} disabled={disabled} onClick={() => onAction(w, tileLink, {})}>
          <Image img={w.props.image} /><span className="cover-tile-title" aria-hidden="true">{title}</span>
        </button>
      ) : (
        <div className="cover-tile"><Image img={w.props.image} /><span className="cover-tile-title" aria-hidden="true">{title}</span></div>
      )}
      <h3 className="card-title">{title}</h3>
      {str(w.props.description) ? <p>{str(w.props.description)}</p> : null}
      {tags.length ? <ul className="tags" aria-label={title}>{tags.map((t) => <li key={t}>{t}</li>)}</ul> : null}
      {rest.length ? (
        <div className="row">
          {rest.map((a) => <button key={a.id} type="button" className="secondary" disabled={deadAction({ disabled, retired }, a)} onClick={() => onAction(w, a, {})}>{a.label}</button>)}
        </div>
      ) : null}
    </section>
  );
}

export function ChecklistCard({ w }: WidgetProps) {
  const items = rows(w.props.items);
  const state = (w.props.state_labels && typeof w.props.state_labels === 'object' ? w.props.state_labels : {}) as Record<string, unknown>;
  const groups = (w.props.group_labels && typeof w.props.group_labels === 'object' ? w.props.group_labels : {}) as Record<string, unknown>;
  const item = (it: Record<string, unknown>) => (
    <li key={str(it.id)} className={it.done === true ? 'done' : undefined}>
      {typeof it.done === 'boolean' ? <span className="mark" aria-hidden="true">{it.done ? '✓' : '○'}</span> : null}
      <span>{str(it.text)}</span>
      {typeof it.done === 'boolean' ? <span className="state"> ({str(it.done ? state.done : state.todo)})</span> : null}
    </li>
  );
  return (
    <section className="widget card" aria-label={w.a11y.label}>
      <h3 className="card-title">{str(w.props.title)}</h3>
      {w.props.variant === 'for_not_for'
        ? (['for', 'not_for'] as const).map((g) => (
          <div key={g}>
            <h4 className="group">{str(groups[g])}</h4>
            <ul role="list" aria-label={str(groups[g])}>{items.filter((it) => it.group === g).map(item)}</ul>
          </div>
        ))
        : <ol role="list" aria-label={str(w.props.title) || w.a11y.label}>{items.map(item)}</ol>}
    </section>
  );
}

export function CommunityCard({ w, disabled, onAction }: WidgetProps) {
  const name = str(w.props.name);
  const join = navigate(w);
  const count = (w.props.member_count && typeof w.props.member_count === 'object' ? w.props.member_count : null) as Fig | null;
  const label = str((w.props.join as { label?: unknown } | undefined)?.label) || join?.label || '';
  return (
    <section className="widget card" role={roleOf(w.a11y.role)} aria-label={name ? `${w.a11y.label}: ${name}` : w.a11y.label}>
      <Image img={w.props.image} />
      <h3 className="card-title">{name}</h3>
      {str(w.props.description) ? <p>{str(w.props.description)}</p> : null}
      {count && str(count.display) ? <p className="meta"><data value={str(count.canonical)}>{str(count.display)}</data></p> : null}
      {join ? <div className="row"><button type="button" className="primary" disabled={disabled} onClick={() => onAction(w, join, {})}>{label.includes(name) || !name ? label : `${label} (${name})`}</button></div> : null}
    </section>
  );
}

export function CalendarCard({ w, disabled, onAction }: WidgetProps) {
  const open = navigate(w);
  const ask = w.actions.find((a) => a.kind === 'ask' && a.asks);
  const events = rows(w.props.events);
  const whereOf = (e: Record<string, unknown>) => (e.where && typeof e.where === 'object' ? e.where : {}) as Record<string, unknown>;
  // One link for the card when every online event points to the same page (D-312): a button per row repeated it.
  const links = [...new Set(events.map(whereOf).filter((x) => x.kind === 'online' && str(x.link_id)).map((x) => str(x.link_id)))];
  const shared = open && links.length === 1 && events.every((e) => whereOf(e).kind === 'online') ? events.map(whereOf)[0] : null;
  return (
    <section className="widget card calendar" aria-label={w.a11y.label}>
      <h3 className="card-title">{w.a11y.label}</h3>
      {lead(w)}
      <ol role="list" aria-label={w.a11y.label} className="events timeline">
        {events.map((e) => {
          const where = whereOf(e);
          return (
            <li key={str(e.id)} className="timeline-item">
              <span className="timeline-dot" aria-hidden="true" />
              <p className="timeline-date"><Time fig={e.date} />{e.start ? <>{' '}<Time fig={e.start} /></> : null}{e.end ? <>{' - '}<Time fig={e.end} /></> : null}</p>
              <p className="timeline-title">{str(e.title)}</p>
              {!shared && str(where.label) ? <p className="meta">{str(where.label)}</p> : null}
              {!shared && where.kind === 'online' && open && str(where.link_id) ? (
                <button type="button" className="secondary" aria-label={`${open.label}: ${str(e.title)}`} disabled={disabled} onClick={() => onAction(w, open, { link: str(where.link_id) })}>{open.label}</button>
              ) : null}
              {ask?.asks?.[str(e.id)] ? (
                <button type="button" className="secondary ask" aria-label={ask.button ? ask.asks[str(e.id)] : undefined} disabled={disabled} onClick={() => onAction(w, ask, { item: str(e.id) })}>{ask.button || ask.asks[str(e.id)]}</button>
              ) : null}
            </li>
          );
        })}
      </ol>
      {shared && open ? (
        <div className="row card-foot">
          <button type="button" className="secondary" disabled={disabled} onClick={() => onAction(w, open, { link: str(shared.link_id) })}>{`${open.label}: ${str(shared.label)}`}</button>
        </div>
      ) : null}
    </section>
  );
}

export function KanbanCard({ w }: WidgetProps) {
  return (
    <section className="widget card" role={roleOf(w.a11y.role)} aria-label={w.a11y.label}>
      <h3 className="card-title">{w.a11y.label}</h3>
      <div className="board">
        {rows(w.props.columns).map((c) => (
          <div key={str(c.id)} className="column">
            <h4 className="group">{str(c.title)}</h4>
            <ul role="list" aria-label={str(c.title)}>
              {rows(c.cards).map((k) => (
                <li key={str(k.id)}>
                  <span>{str(k.title)}</span>
                  {k.date ? <>{' '}<Time fig={k.date} /></> : null}
                  {str(k.owner_role) ? <span className="meta"> {str(k.owner_role)}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
