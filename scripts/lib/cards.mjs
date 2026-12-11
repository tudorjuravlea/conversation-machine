// cards.mjs — the record-fed component kinds (SPEC 6.4.27, 14.1, 1.4.0): what a card shows, resolved from the lock and
// the session. Pure; shared by G3 (CM-UI-019 to 023) and, from PLAN step 34, the runtime's show tools.
//
// recordFor(lock, id)                       the record, or undefined.
// selectedRecords(lock, comp, selected)     the records the card shows: every record of a calendar instance (its
//                                           `records`, in order); for a carousel (1.6.0) the ids `selected` lists, in
//                                           its order, when each is one of the instance's `records` and none repeats,
//                                           or every record when `selected` is left out; else the one `selected` names
//                                           when it is one of the instance's `records`; [] otherwise.
// factView(lock, factId, lang, date, switches)
//                                           { display, canonical, text } of a public fact in force for the session (its
//                                           `value`, or its statement as `text` for a place), or null when out of force.
// imageOf(lock, linkId, lang)               { url, alt } of an image link.
// doneWhen(cond, slots)                     a checklist item's done flag on the session's slots.
// resolveCardProps(lock, comp, selected, { language, date, switches, slots })
//                                           the props the record gives (every contract prop except the model's `lead`),
//                                           or null when no record is selected. Calendar events are ordered by canonical
//                                           date, then start, then id; a fact out of force leaves its field out.
// imageHosts(lock)                          the hosts of the lock's image links, sorted (the app's img-src, 6.4.23).
// itemAskText(template, title)              an item ask's message (1.6.0, D-307): the label text with its one
//                                           ITEM_PLACEHOLDER replaced by the item's title.
// itemAsks(comp, props, template)           { <item id>: message } for each item of the kind's itemAsk list prop, or
//                                           null for a kind without item asks.
import { factsLookup } from './facts.mjs';
import { plainImageHost } from './links.mjs';
import { KIND_CONTRACTS, ITEM_PLACEHOLDER } from './component-schema.mjs';

export const recordFor = (lock, id) => (lock.records ?? []).find((r) => r.id === id);

export function selectedRecords(lock, comp, selected) {
  const ids = comp.records ?? [];
  if (comp.kind === 'calendar_card') return ids.map((id) => recordFor(lock, id)).filter(Boolean);
  if (comp.kind === 'cover_carousel') {
    if (selected === undefined) return ids.map((id) => recordFor(lock, id)).filter(Boolean);
    if (!Array.isArray(selected) || !selected.length || new Set(selected).size !== selected.length || selected.some((id) => !ids.includes(id))) return [];
    return selected.map((id) => recordFor(lock, id)).filter(Boolean);
  }
  return ids.includes(selected) ? [recordFor(lock, selected)].filter(Boolean) : [];
}

export function factView(lock, factId, lang, date, switches) {
  const f = lock.facts.find((x) => x.id === factId);
  if (!f) return null;
  const row = factsLookup(lock, { topic: f.topic }, lang, date, switches).facts.find((x) => x.id === factId);
  if (!row) return null;
  return { display: row.value?.display ?? row.text, canonical: row.value?.canonical ?? '', text: row.text };
}

export function imageOf(lock, linkId, lang) {
  const l = lock.links.find((x) => x.id === linkId);
  return l ? { url: l.url, alt: l.alt?.[lang] ?? '' } : null;
}

export function doneWhen(cond, slots = {}) {
  if (!cond) return undefined;
  const v = slots[cond.slot];
  if (v === undefined || v === null) return false;
  return cond.equals === undefined ? true : v === cond.equals;
}

const label = (lock, key, lang) => lock.approved_content.find((c) => c.key === key)?.text?.[lang];
const linkLabel = (lock, id, lang) => lock.links.find((x) => x.id === id)?.label?.[lang] ?? '';
const fig = (v) => (v ? { display: v.display, canonical: v.canonical } : undefined);
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const byUnit = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function resolveCardProps(lock, comp, selected, { language: lang, date, switches = {}, slots = {} } = {}) {
  const recs = selectedRecords(lock, comp, selected);
  if (!recs.length) return null;
  const fv = (id) => (id ? factView(lock, id, lang, date, switches) : null);
  const r = recs[0];
  switch (comp.kind) {
    case 'profile_card':
      return clean({ name: r.name, role: r.role[lang], photo: r.photo ? imageOf(lock, r.photo, lang) : undefined, bio: r.bio[lang],
        links: (r.links ?? []).map((id) => ({ id, label: linkLabel(lock, id, lang) })) });
    case 'cover_card':
      return { image: imageOf(lock, r.image, lang), title: r.title[lang], description: r.description[lang], tags: r.tags?.[lang] ?? [] };
    case 'cover_carousel':
      return { items: recs.map((c) => clean({ id: c.id, image: imageOf(lock, c.image, lang), title: c.title[lang], description: c.description[lang], tags: c.tags?.[lang] ?? [], link_id: c.link })),
        nav_labels: { previous: label(lock, 'label.previous', lang), next: label(lock, 'label.next', lang) } };
    case 'checklist_card': {
      const items = r.items.map((it) => clean({ id: it.id, text: it.text[lang], group: it.group, done: doneWhen(it.done_when, slots) }));
      return clean({ title: r.title[lang], variant: r.variant, items,
        group_labels: r.variant === 'for_not_for' ? { for: label(lock, 'label.for', lang), not_for: label(lock, 'label.not_for', lang) } : undefined,
        state_labels: r.items.some((it) => it.done_when) ? { done: label(lock, 'label.done', lang), todo: label(lock, 'label.todo', lang) } : undefined });
    }
    case 'community_card':
      return clean({ name: r.name[lang], description: r.description[lang], member_count: fig(fv(r.member_count)),
        image: r.image ? imageOf(lock, r.image, lang) : undefined, join: { label: linkLabel(lock, r.join, lang) } });
    case 'calendar_card': {
      const events = recs.map((e) => {
        const d = fv(e.date);
        if (!d) return null;
        const where = e.where.kind === 'online'
          ? clean({ kind: 'online', label: linkLabel(lock, e.where.link, lang), link_id: e.where.link })
          : { kind: 'place', label: fv(e.where.place)?.text ?? '' };
        return clean({ id: e.id, title: e.title[lang], date: fig(d), start: fig(fv(e.start)), end: fig(fv(e.end)), where });
      }).filter(Boolean);
      events.sort((a, b) => byUnit(a.date.canonical, b.date.canonical) || byUnit(a.start?.canonical ?? '', b.start?.canonical ?? '') || byUnit(a.id, b.id));
      return { events };
    }
    case 'kanban_card':
      return { columns: r.columns.map((c) => ({ id: c.id, title: c.title[lang],
        cards: r.cards.filter((k) => k.column === c.id).map((k) => clean({ id: k.id, title: k.title[lang], date: fig(fv(k.date)), owner_role: k.owner_role?.[lang] })) })) };
    default:
      return null;
  }
}

export function imageHosts(lock) {
  // Only plain DNS hosts (CM-LOCK-036, M5-EVAL E5-07): a host that could widen or break the policy never reaches it.
  return [...new Set(lock.links.filter((l) => l.kind === 'image' && plainImageHost(l.url)).map((l) => new URL(l.url).host))].sort(byUnit);
}

export function itemAskText(template, title) {
  return String(template).replace(ITEM_PLACEHOLDER, () => String(title)); // a function: a title's $ is literal
}

export function itemAsks(comp, props, template) {
  const list = KIND_CONTRACTS[comp.kind]?.itemAsk;
  if (!list) return null;
  return Object.fromEntries((props?.[list] ?? []).map((it) => [it.id, itemAskText(template, it.title)]));
}
