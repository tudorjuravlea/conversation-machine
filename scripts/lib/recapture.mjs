// recapture.mjs — what changed since the saved lock (SPEC 7.2, 30.1; D-078, D-079). Pure; never edits the lock.
//
// captureChanges({ lock, sources: { rows, previousRows, oldText, newText }, figuresOf, date }) -> changes
//   A lock source matches a row by id, else by origin URL (its previous SOURCES.json row's, else its own), a web row
//   first. oldText(source) is the file the lock hashed while still on disk with that hash, else null.
//   changes = { date, lock: { version, status }, sources: { changed, html_only, removed, added, unchanged },
//     entries: [{ pointer, entry, source_id, span, old, new: { ..., located_by }, moved, figures_changed, dates_changed }],
//     expired: [{ id, valid_to }], switch_proposals }
//   html_only: the HTML snapshot changed but its text did not (a re-freeze with no text decision is enough). An entry
//   is a cited paragraph that changed or only moved (`moved`: same text, another number; renumber the span), or an
//   entry citing a changed source by `source_ids` alone (`span: null`). A paragraph found only by similar text (word
//   overlap of one half or more) is not offered when its figures differ and its words other than numbers overlap
//   under 0.8 (D-086).
// switchProposals(lock, { textOf, figuresOf, date }) -> per enum switch with a dated value: { switch, current_default,
//   proposal, basis, date, values: [{ value, facts, from, to, dates_from }] }. Dates: the `when` facts' valid_from /
//   valid_to, else the date figures in the paragraphs they cite (yearless dates take the capture year). Proposal: the
//   one value whose dates hold the date; else the one undated value; else null with the reason. Yearless dates whose
//   last (in text order) falls before the first make a range across the new year: on a date up to its end it runs
//   from the previous year's start, otherwise from this year's start to next year's end (D-086).
// changesSummary(changes) -> capture/CHANGES.md.
import { resolveSpan, splitParagraphs, normaliseSource } from './spans.mjs';

const key = (f) => `${f.kind}|${f.canonical}`;
const sameSet = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const sorted = (figs) => [...new Set(figs.map(key))].sort();
const words = (t) => new Set(t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
const letters = (t) => new Set([...words(t)].filter((w) => !/\p{N}/u.test(w)));
const jaccard = (a, b) => { let inter = 0; for (const w of a) if (b.has(w)) inter++; return inter / (a.size + b.size - inter || 1); };

/** Where an old paragraph is in the new text: the same text, the span's quote, or the most similar paragraph. */
function locate(oldPara, span, newText) {
  const ps = splitParagraphs(newText);
  if (oldPara !== null) {
    const same = ps.find((p) => p.text === oldPara);
    if (same) return { paragraph: same.n, text: same.text, located_by: 'same text' };
  }
  if (span.quote !== undefined) {
    const r = resolveSpan({ source_id: span.source_id, quote: span.quote }, newText);
    if (r.ok) return { paragraph: r.paragraph, text: ps[r.paragraph - 1].text, located_by: 'quote' };
  }
  if (oldPara === null) {
    const r = resolveSpan(span, newText);
    return r.ok ? { paragraph: r.paragraph, text: ps[r.paragraph - 1].text, located_by: 'paragraph number' } : null;
  }
  const a = words(oldPara);
  let best = null;
  for (const p of ps) {
    const b = words(p.text);
    let inter = 0;
    for (const w of a) if (b.has(w)) inter++;
    const score = inter / (a.size + b.size - inter || 1);
    if (score >= 0.5 && (!best || score > best.score)) best = { score, p };
  }
  return best ? { paragraph: best.p.n, text: best.p.text, located_by: 'similar text' } : null;
}

function datesIn(text, figuresOf, year) {
  const out = [];
  for (const f of figuresOf(text)) {
    if (f.kind !== 'date') continue;
    if (/^\d{4}-\d\d-\d\d$/.test(f.canonical)) out.push({ date: f.canonical, full: true });
    else if (/^--\d\d-\d\d$/.test(f.canonical)) out.push({ date: `${year}${f.canonical.slice(1)}`, full: false });
  }
  return out;
}

export function switchProposals(lock, { textOf, figuresOf, date }) {
  const out = [];
  const year = date.slice(0, 4);
  for (const sw of lock.switches ?? []) {
    if (sw.type !== 'enum') continue;
    const values = (sw.values ?? []).map((value) => {
      const facts = (lock.facts ?? []).filter((f) => !f.deprecated && f.when?.switch === sw.id && f.when.equals === value);
      let from = null;
      let to = null;
      let datesFrom = null;
      const fromFields = facts.filter((f) => f.valid_from || f.valid_to);
      if (fromFields.length) {
        const froms = fromFields.map((f) => f.valid_from).filter(Boolean).sort();
        const tos = fromFields.map((f) => f.valid_to).filter(Boolean).sort();
        from = froms[0] ?? null;
        to = tos.at(-1) ?? null;
        datesFrom = 'valid_from/valid_to';
      } else {
        const found = [];
        const cited = [];
        for (const f of facts) {
          for (const span of f.provenance?.spans ?? []) {
            const text = textOf(span.source_id);
            if (text === null) continue;
            const r = resolveSpan(span, text);
            if (!r.ok) continue;
            const para = splitParagraphs(text)[r.paragraph - 1].text;
            found.push(...datesIn(para, figuresOf, year));
            cited.push(`${span.source_id} paragraph ${r.paragraph}`);
          }
        }
        const full = found.filter((d) => d.full);
        const use = (full.length ? full : found).map((d) => d.date).sort();
        if (use.length) {
          from = use[0];
          to = use.at(-1);
          const first = found[0]?.date.slice(4);
          const last = found.at(-1)?.date.slice(4);
          if (!full.length && last < first) {
            // A yearless range across the new year (1 December to 15 January): the one that holds the date, if any.
            const y = Number(year);
            const md = date.slice(4);
            [from, to] = md <= last ? [`${y - 1}${first}`, `${y}${last}`] : [`${y}${first}`, `${y + 1}${last}`];
          }
          datesFrom = `date figures in ${[...new Set(cited)].join(', ')}`;
        }
      }
      return { value, facts: facts.map((f) => f.id), from, to, dates_from: datesFrom };
    });
    if (!values.some((v) => v.dates_from)) continue;
    const holds = values.filter((v) => v.dates_from && (!v.from || v.from <= date) && (!v.to || date <= v.to));
    const undated = values.filter((v) => !v.dates_from);
    let proposal = null;
    let basis;
    if (holds.length === 1) { proposal = holds[0].value; basis = `its dates (${holds[0].from ?? '…'} to ${holds[0].to ?? '…'}) hold ${date}`; }
    else if (holds.length > 1) basis = `the dates of ${holds.map((v) => v.value).join(', ')} all hold ${date}; the owner decides`;
    else if (undated.length === 1) { proposal = undated[0].value; basis = `no dated value holds ${date}, and ${undated[0].value} is the only value without dates`; }
    else basis = `no dated value holds ${date}, and ${undated.length ? `${undated.map((v) => v.value).join(', ')} have no dates` : 'every value has dates'}; the owner decides`;
    out.push({ switch: sw.id, current_default: sw.default, proposal, basis, date, values });
  }
  return out;
}

export function captureChanges({ lock, sources, figuresOf, date }) {
  const { rows, previousRows, oldText, newText } = sources;
  const live = rows.filter((r) => !r.missing_since);
  const prevById = new Map(previousRows.map((r) => [r.id, r]));
  const matchOf = new Map();
  for (const s of lock.sources ?? []) {
    let row = live.find((r) => r.id === s.id);
    const origin = prevById.get(s.id)?.origin ?? s.origin;
    // A local copy replaced by its web page: the web row (same origin URL, with an html snapshot) is the match.
    const web = origin ? live.find((r) => r.origin === origin && r.html) : undefined;
    if (web && !row?.html) row = web;
    if (!row && origin) row = live.find((r) => r.origin === origin);
    matchOf.set(s.id, row ?? null);
  }
  const changed = [];
  const htmlOnly = [];
  const removed = [];
  let unchanged = 0;
  const textNow = new Map();
  for (const s of lock.sources ?? []) {
    const row = matchOf.get(s.id);
    const ref = { id: s.id, locator: s.locator, ...(s.origin ? { origin: s.origin } : {}) };
    if (!row) { removed.push(ref); continue; }
    textNow.set(s.id, normaliseSource(newText(row)));
    if (row.id === s.id && row.sha256 === s.sha256) {
      if (s.html && row.html && row.html.sha256 !== s.html.sha256) htmlOnly.push(ref); else unchanged++;
      continue;
    }
    changed.push({ ...ref, ...(row.id !== s.id ? { row_id: row.id } : {}), ...(row.id !== s.id ? { now_locator: row.locator } : {}) });
  }
  const matched = new Set([...[...matchOf.values()].filter(Boolean).map((r) => r.id), ...(lock.sources ?? []).map((s) => s.id)]);
  const added = live.filter((r) => !matched.has(r.id)).map((r) => ({ id: r.id, locator: r.locator, ...(r.origin ? { origin: r.origin } : {}) }));

  const changedIds = new Set(changed.map((c) => c.id));
  const removedIds = new Set(removed.map((c) => c.id));
  const entries = [];
  const visit = (arr, section, idKey) => (arr ?? []).forEach((e, i) => {
    const seen = new Set();
    const spanned = new Set((e.provenance?.spans ?? []).map((sp) => sp.source_id));
    for (const sid of e.provenance?.source_ids ?? []) {
      if (spanned.has(sid) || (!changedIds.has(sid) && !removedIds.has(sid))) continue;
      entries.push({ pointer: `/${section}/${i}`, entry: e[idKey], source_id: sid, span: null, old: null, new: null, moved: false, figures_changed: true, dates_changed: true });
    }
    for (const span of e.provenance?.spans ?? []) {
      const sig = JSON.stringify(span);
      if (seen.has(sig)) continue;
      seen.add(sig);
      if (!changedIds.has(span.source_id) && !removedIds.has(span.source_id)) continue;
      const s = lock.sources.find((x) => x.id === span.source_id);
      const before = oldText(s);
      let old = null;
      if (before !== null) {
        const r = resolveSpan(span, before);
        if (r.ok) { const t = splitParagraphs(before)[r.paragraph - 1].text; old = { paragraph: r.paragraph, text: t, figures: sorted(figuresOf(t)) }; }
      }
      let now = null;
      if (textNow.has(span.source_id)) {
        const at = locate(old?.text ?? null, span, textNow.get(span.source_id));
        if (at) now = { paragraph: at.paragraph, text: at.text, figures: sorted(figuresOf(at.text)), located_by: at.located_by };
        // A sibling paragraph ("Adults pay 10 EUR" for "Children pay 5 EUR") is not offered: other words and other figures.
        if (at?.located_by === 'similar text' && old && !sameSet(old.figures, now.figures) && jaccard(letters(old.text), letters(at.text)) < 0.8) now = null;
      }
      const moved = Boolean(old && now && old.text === now.text && old.paragraph !== now.paragraph);
      if (old && now && old.text === now.text && !moved) continue;
      const dates = (x) => (x?.figures ?? []).filter((k) => k.startsWith('date|'));
      entries.push({ pointer: `/${section}/${i}`, entry: e[idKey], source_id: span.source_id, span, old, new: now, moved,
        figures_changed: !old || !now || !sameSet(old.figures, now.figures), dates_changed: !old || !now || !sameSet(dates(old), dates(now)) });
    }
  });
  visit(lock.facts, 'facts', 'id');
  visit(lock.approved_content, 'approved_content', 'key');
  const expired = (lock.facts ?? []).filter((f) => f.valid_to && f.valid_to < date).map((f) => ({ id: f.id, valid_to: f.valid_to }));
  const textOf = (sid) => (textNow.has(sid) ? textNow.get(sid) : null);
  return {
    date, lock: { version: lock.meta?.version, status: lock.meta?.status },
    sources: { changed, html_only: htmlOnly, removed, added, unchanged },
    entries, expired,
    switch_proposals: switchProposals(lock, { textOf, figuresOf, date }),
  };
}

export function changesSummary(c) {
  const L = [`# What changed since the saved lock (${c.date})`, '',
    `Written by \`cm capture\`. The lock (version ${c.lock.version ?? '?'}, ${c.lock.status ?? '?'}) was not touched: decide what the bot should say now,`,
    'edit the draft, and run `cm freeze`. Until then G0 reports the changed source hashes (exit 2).', '',
    '## Sources', ''];
  const list = (name, arr) => L.push(`- ${name}: ${arr.length ? arr.map((s) => `${s.id}${s.row_id ? ` (now ${s.row_id})` : ''}${s.origin ? ` ${s.origin}` : ''}`).join('; ') : 'none'}`);
  list('Changed', c.sources.changed);
  list('HTML changed, text unchanged (freeze again; no text to decide)', c.sources.html_only ?? []);
  list('Removed', c.sources.removed);
  list('Added (not cited by the lock yet)', c.sources.added);
  L.push(`- Unchanged: ${c.sources.unchanged}`, '', '## Cited paragraphs that changed', '');
  if (!c.entries.length) L.push('None.');
  for (const e of c.entries) {
    L.push(`### ${e.entry} (${e.pointer}), ${e.source_id}`, '');
    if (!e.span) { L.push('- Cites this changed source by `source_ids` alone, with no span: check its text against the new snapshot.', ''); continue; }
    if (e.moved) { L.push(`- Moved, text unchanged: paragraph ${e.old.paragraph} is now paragraph ${e.new.paragraph}; renumber the span. ${e.new.text.replace(/\n/g, ' ')}`, ''); continue; }
    L.push(`- Before${e.old ? ` (paragraph ${e.old.paragraph})` : ''}: ${e.old ? e.old.text.replace(/\n/g, ' ') : 'not available (the snapshot the lock hashed is no longer on disk)'}`);
    L.push(`- Now${e.new ? ` (paragraph ${e.new.paragraph}, found by ${e.new.located_by})` : ''}: ${e.new ? e.new.text.replace(/\n/g, ' ') : 'not found in the new snapshot'}`);
    L.push(`- Figures changed: ${e.figures_changed ? 'yes' : 'no'}; dates changed: ${e.dates_changed ? 'yes' : 'no'}`, '');
  }
  L.push('', '## Facts past their valid_to', '', c.expired.length ? c.expired.map((f) => `- ${f.id} (valid_to ${f.valid_to})`).join('\n') : 'None.', '');
  L.push('## Phase switches', '');
  if (!c.switch_proposals.length) L.push('No enum switch has dated values.');
  for (const p of c.switch_proposals) {
    L.push(`- \`${p.switch}\`: proposed ${p.proposal === null ? 'nothing' : `\`${p.proposal}\``} for ${p.date} (default now \`${p.current_default}\`): ${p.basis}.`);
    for (const v of p.values) L.push(`  - \`${v.value}\`: ${v.dates_from ? `${v.from ?? '…'} to ${v.to ?? '…'} (from ${v.dates_from})` : 'no dates'}`);
  }
  L.push('', 'A proposal is not applied. The switch default changes only when the owner edits the draft and freezes it.', '');
  return L.join('\n');
}
