// CoverCarousel.tsx — cover_carousel (SPEC 14.1, schema 1.6.0; PLAN step 61, D-307): cover records as a horizontal,
// swipeable row of cards. CSS scroll snap does the swiping (globals.css, the carousel block); the previous and next
// buttons scroll by about one card for keyboard and mouse users. A labelled region; each card a group named by its
// title; images with their lock alt and no referrer. Per card: a link-out (its record's link, through the gesture
// endpoint) and an item ask, whose message the server filled ({item} replaced by the title) and the click sends as the
// visitor's own message. Nothing fires on mount, on a timer or while streaming.
import { useRef, useState } from 'react';
import { type WidgetProps, roleOf, str, rows } from './types';
import { Image } from './Cards';

export function CoverCarousel({ w, disabled, onAction }: WidgetProps) {
  const track = useRef<HTMLDivElement>(null);
  const items = rows(w.props.items);
  const nav = (w.props.nav_labels && typeof w.props.nav_labels === 'object' ? w.props.nav_labels : {}) as Record<string, unknown>;
  const open = w.actions.find((a) => a.kind === 'navigate');
  const ask = w.actions.find((a) => a.kind === 'ask' && a.asks);
  const scroll = (dir: 1 | -1) => {
    const t = track.current;
    if (t) t.scrollBy({ left: dir * Math.max(t.clientWidth * 0.8, 200) });
  };
  // D-316: the card nearest the start of the row is the current one; dots show it and jump to a card.
  const [active, setActive] = useState(0);
  const [ends, setEnds] = useState({ start: true, end: items.length <= 1 });
  const onScroll = () => {
    const t = track.current;
    if (!t) return;
    const cards = Array.from(t.children) as HTMLElement[];
    let best = 0;
    cards.forEach((c, i) => { if (Math.abs(c.offsetLeft - t.offsetLeft - t.scrollLeft) < Math.abs(cards[best].offsetLeft - t.offsetLeft - t.scrollLeft)) best = i; });
    setActive(best);
    setEnds({ start: t.scrollLeft <= 2, end: t.scrollLeft + t.clientWidth >= t.scrollWidth - 2 });
  };
  const goTo = (i: number) => {
    const t = track.current;
    const c = t?.children[i] as HTMLElement | undefined;
    if (t && c) t.scrollTo({ left: c.offsetLeft - t.offsetLeft });
  };
  const chevron = (d: string) => <svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 20 20"><path d={d} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  return (
    <section className="widget card carousel" role={roleOf(w.a11y.role)} aria-roledescription="carousel" aria-label={w.a11y.label}>
      {str(w.props.lead) ? <p className="lead">{str(w.props.lead)}</p> : null}
      <div className="carousel-frame">
      {items.length > 1 ? <button type="button" className="carousel-chevron prev" aria-label={str(nav.previous)} aria-controls={`${w.instanceId}-track`} disabled={ends.start} onClick={() => scroll(-1)}>{chevron('M12.5 4.5 7 10l5.5 5.5')}</button> : null}
      <div className="carousel-track" id={`${w.instanceId}-track`} ref={track} onScroll={onScroll}>
        {items.map((it) => {
          const id = str(it.id);
          const title = str(it.title);
          const tags = Array.isArray(it.tags) ? (it.tags as unknown[]).map(str).filter(Boolean) : [];
          const text = ask?.asks?.[id] ?? '';
          return (
            <div key={id} className="carousel-item" role="group" aria-roledescription="slide" aria-label={title}>
              {/* D-315: the tile (image, and the title a theme may show on it) is the link-out itself. */}
              {open && str(it.link_id) ? (
                <button type="button" className="cover-tile" aria-label={`${open.label}: ${title}`} disabled={disabled} onClick={() => onAction(w, open, { link: str(it.link_id) })}>
                  <Image img={it.image} /><span className="cover-tile-title" aria-hidden="true">{title}</span>
                </button>
              ) : (
                <div className="cover-tile"><Image img={it.image} /><span className="cover-tile-title" aria-hidden="true">{title}</span></div>
              )}
              <h3 className="card-title">{title}</h3>
              {str(it.description) ? <p>{str(it.description)}</p> : null}
              {tags.length ? <ul className="tags" aria-label={title}>{tags.map((t) => <li key={t}>{t}</li>)}</ul> : null}
              {ask && text ? (
                <div className="row">
                  {ask && text ? <button type="button" className="secondary ask" aria-label={ask.button ? text : undefined} disabled={disabled} onClick={() => onAction(w, ask, { item: id })}>{ask.button || text}</button> : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {items.length > 1 ? <button type="button" className="carousel-chevron next" aria-label={str(nav.next)} aria-controls={`${w.instanceId}-track`} disabled={ends.end} onClick={() => scroll(1)}>{chevron('M7.5 4.5 13 10l-5.5 5.5')}</button> : null}
      </div>
      {items.length > 1 ? (
        <div className="carousel-dots" role="group" aria-label={w.a11y.label}>
          {items.map((it, i) => <button key={str(it.id)} type="button" className="carousel-dot" aria-label={str(it.title)} aria-current={i === active ? 'true' : undefined} aria-controls={`${w.instanceId}-track`} onClick={() => goTo(i)} />)}
        </div>
      ) : null}
    </section>
  );
}
