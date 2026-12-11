// figures.mjs — figure extraction, canonical forms, the figure licence and the label check (SPEC 13.4).
//
// extractFigures(text, { profile, terms, allow, numberFormat })
//   -> { P, F, map, figures: [{ kind, canonical, value, raw, start, end }] }
//   P is the prepared text (NFKC, Cf removed, every \p{Nd} digit mapped through the pinned table).
//   F is P folded code point by code point (lower case, no diacritics); figure offsets are into F and
//   `map[i]` gives the offset in P. Kinds and canonical forms:
//     money    "40.00 EUR"        symbol, code or word before or after a number, or a number word
//     percent  "15%"
//     time     "10:00" (24 h)     H:MM, HH:MM, optional am/pm, "10h", "18h30", "18 h 30", "18.30 uur" (an hour suffix
//                                 that is also a duration unit, Dutch "uur", makes a time only with minutes)
//     date     "--03-14" | "2026-03-14"   day and month name (either order, "of"/"de"), DD/MM[/YYYY], ISO
//     duration "90 min" | "2 d" | "3 mo" | "1 y"   number plus a unit word (hours become minutes, weeks days)
//     number   "12.5"             any other digit group, or a number word (a lexicon entry may span words:
//                                 French "quatre-vingt-dix", "soixante et onze")
//   A profile whose thousands group is a space reads "1 234,50" as one number (NFKC has made U+00A0 and U+202F
//   plain spaces).
//   `value` is the plain number as written (for bare-number licensing), or null for times and dates.
//   Not figures: `terms`, allow-listed URLs and addresses (`allow`), list markers at a line start,
//   the words in the profile's `notBareFigures` ("one", "un") and ordinals with no month or weekday.
//
// judgeFigures(text, ctx) -> { figures, unlicensed: [...], mislabelled: [...] }
//   ctx: { profile, terms, allow, licensed: [{kind, canonical, value, labels}], labelIndex: [...],
//          userFigures: [{kind, canonical}], declaredKinds: Set }
//   A figure is licensed by a licensed entry of the same kind and canonical value; a bare number also by
//   the numeric part of a licensed figure of another kind when its sentence holds one of that figure's
//   labels; a user-typed figure licenses only a kind the bot declares no data for. A licensed money,
//   percent or duration figure is mislabelled (CM-GROUND-013) when its sentence holds a label of a
//   different entry of the same kind and none of its own labels.
import { prepare, foldWithMap, foldPhrase, findPhrase, sentences } from './text.mjs';
import { findLinks, isAllowedLink } from './links.mjs';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// An empty list matches nothing (never the empty string): a profile may leave a list empty (F-014).
const alt = (words) => (words.length ? [...words].sort((a, b) => b.length - a.length).map(esc).join('|') : '(?!)');
const NUM_PLAIN = '\\d+(?:[.,]\\d+)*';
const NB = '(?<![\\d.,:/])';
const NA = '(?![\\d])(?![.,]\\d)';

export function parseNumber(str, fmt = { decimal: '.', group: ',' }) {
  const s = str.replace(/\s/g, '');
  if (!/^\d+(?:[.,]\d+)*$/.test(s)) return null;
  const seps = [...s.matchAll(/[.,]/g)].map((m) => m[0]);
  let int = s; let dec = '';
  if (seps.length) {
    const last = s.search(/[.,][^.,]*$/);
    const kinds = new Set(seps);
    if (kinds.size === 2) { int = s.slice(0, last).replace(/[.,]/g, ''); dec = s.slice(last + 1); }
    else if (seps.length > 1) int = s.replace(/[.,]/g, '');
    else {
      const after = s.slice(last + 1);
      if (seps[0] === fmt.group && after.length === 3) int = s.replace(/[.,]/g, '');
      else { int = s.slice(0, last); dec = after; }
    }
  }
  int = int.replace(/^0+(?=\d)/, '');
  dec = dec.replace(/0+$/, '');
  return dec ? `${int}.${dec}` : int;
}

/** A digit group, with an optional magnitude suffix of the profile ("20k", "1.5 million"), as a plain decimal string
 *  scaled by the suffix (M6-EVAL E6-01); null when the digits do not parse. */
export function parseScaled(str, fmt, profile) {
  const mag = profile?.magnitudes;
  const m = /^(.*?\d)\s?(\p{L}+)$/u.exec(String(str).trim());
  if (!m || !mag) return parseNumber(str, fmt);
  const factor = (mag.attached ?? {})[m[2]] ?? (mag.spaced ?? {})[m[2]];
  const n = parseNumber(m[1], fmt);
  if (n === null || !factor) return n;
  const zeros = Math.round(Math.log10(factor));
  const [i, d = ''] = n.split('.');
  const digits = i + d.padEnd(zeros, '0');
  const int = digits.slice(0, i.length + zeros).replace(/^0+(?=\d)/, '');
  const dec = digits.slice(i.length + zeros).replace(/0+$/, '');
  return dec ? `${int}.${dec}` : int;
}

const money2 = (n) => {
  const [i, d = ''] = n.split('.');
  return `${i}.${(d + '00').slice(0, 2)}`;
};
const pad2 = (n) => String(n).padStart(2, '0');

function compile(profile) {
  if (profile.__compiled) return profile.__compiled;
  const months = profile.months;
  const MONTH = alt(Object.keys(months));
  const DAY = `(\\d{1,2})(?:${alt(profile.ordinalSuffixes)})?`;
  const JOIN = profile.dayMonthJoiners.length ? `(?:\\s+(?:${alt(profile.dayMonthJoiners)}))?` : '';
  const MER = alt(Object.keys(profile.meridiem));
  const cur = profile.currency;
  const SYM = alt(Object.keys(cur.symbols));
  const CODE = alt(cur.codes.map((c) => c.toLowerCase()));
  const CWORD = alt(Object.keys(cur.words));
  const UNIT = alt(Object.keys(profile.durationUnits));
  const QB = profile.durationQualifiersBefore.length ? `(?:(?:${alt(profile.durationQualifiersBefore)})\\s+)?` : '';
  const QA = profile.durationQualifiersAfter.length ? `(?:\\s+(?:${alt(profile.durationQualifiersAfter)}))?` : '';
  const PW = alt(profile.percentWords);
  const W = '(?![\\p{L}\\p{N}])';
  const NUM = profile.numberFormat?.group === ' ' ? `(?:\\d{1,3}(?: \\d{3})+(?:[.,]\\d+)?|${NUM_PLAIN})` : NUM_PLAIN;
  // A digit group with a magnitude suffix ("20k", "1.5m", "20 thousand"; M6-EVAL E6-01) first, else the plain group.
  const mag = profile.magnitudes ?? { attached: {}, spaced: {} };
  const MAGA = alt(Object.keys(mag.attached ?? {}));
  const MAGS = alt(Object.keys(mag.spaced ?? {}));
  const NUMM = `(?:${NUM}(?:${MAGA}|\\s(?:${MAGS}))(?![\\p{L}\\p{N}])|${NUM})`;
  const c = {
    iso: new RegExp(`(?<![\\d-])(\\d{4})-(\\d{2})-(\\d{2})(?![\\d-])`, 'gu'),
    slash: new RegExp(`${NB}(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2}|\\d{4}))?(?![\\d/])`, 'gu'),
    hhmm: new RegExp(`${NB}(\\d{1,2}):(\\d{2})(?:\\s*(${MER}))?(?![\\d:])(?![\\p{L}])`, 'gu'),
    hmer: new RegExp(`${NB}(\\d{1,2})\\s*(${MER})(?![\\p{L}\\p{N}])`, 'gu'),
    hsuf: new RegExp(`${NB}(\\d{1,2})(?:[.:](\\d{2}))?\\s?(${alt(profile.hourSuffix)})(?:\\s?(\\d{2}))?${W}`, 'gu'),
    dayMonth: new RegExp(`${NB}${DAY}${JOIN}\\s+(${MONTH})\\.?(?:,?\\s+(?:${alt(profile.dayMonthJoiners.length ? profile.dayMonthJoiners : ['of'])}\\s+)?(\\d{4}))?${W}`, 'gu'),
    monthDay: new RegExp(`(?<![\\p{L}])(${MONTH})\\.?\\s+${DAY}(?:,?\\s+(\\d{4}))?(?![\\p{L}\\p{N}])(?!:)`, 'gu'),
    symBefore: new RegExp(`(${SYM})\\s?(${NUMM})${NA}`, 'gu'),
    symAfter: new RegExp(`${NB}(${NUMM})\\s?(${SYM})`, 'gu'),
    codeBefore: new RegExp(`(?<![\\p{L}])(${CODE})\\s?(${NUMM})${NA}`, 'gu'),
    codeAfter: new RegExp(`${NB}(${NUMM})\\s?(${CODE})${W}`, 'gu'),
    wordAfter: new RegExp(`${NB}(${NUMM})\\s+(${CWORD})${W}`, 'gu'),
    pctSign: new RegExp(`${NB}(${NUM})\\s?%`, 'gu'),
    pctWord: new RegExp(`${NB}(${NUM})\\s+(?:${PW})${W}`, 'gu'),
    duration: new RegExp(`${NB}(${NUM})(?:\\s+${QB}|(?=\\p{L}))(${UNIT})${QA}${W}`, 'gu'),
    number: new RegExp(`(?<![\\d])(${NUMM})(?:${alt(profile.ordinalSuffixes)})?`, 'gu'),
    listMarker: /(^|\n)[ \t]*(\d{1,3})[.)](?=[ \t])/g,
    words: /[\p{L}]+/gu,
    // Lexicon entries that span words ("quatre-vingt-dix", "soixante et onze"), longest first.
    multi: ['units', 'tens', 'ordinals'].flatMap((k) => Object.entries(profile.numberWords[k])
      .filter(([w]) => /[^\p{L}]/u.test(w)).map(([w, v]) => [w, v, k === 'ordinals'])).sort((a, b) => b[0].length - a[0].length),
  };
  Object.defineProperty(profile, '__compiled', { value: c, enumerable: false });
  return c;
}

function durationCanonical(n, unit) {
  const x = Number(n);
  switch (unit) {
    case 'min': return `${n} min`;
    case 'hour': return `${parseNumber(String(x * 60))} min`;
    case 'day': return `${n} d`;
    case 'week': return `${parseNumber(String(x * 7))} d`;
    case 'month': return `${n} mo`;
    default: return `${n} y`;
  }
}

function timeCanonical(h, m, mer) {
  let hh = Number(h);
  if (mer === 'pm' && hh < 12) hh += 12;
  if (mer === 'am' && hh === 12) hh = 0;
  if (hh > 24 || Number(m) > 59) return null;
  return `${pad2(hh)}:${pad2(m)}`;
}

function dateCanonical(day, month, year) {
  const d = Number(day);
  if (!(d >= 1 && d <= 31) || !(month >= 1 && month <= 12)) return null;
  return `${year ? year : '-'}-${pad2(month)}-${pad2(d)}`;
}

/**
 * One number-word atom at token i: a multi-word lexicon entry, tens joined to a unit ("forty-five", "cuarenta y
 * cinco"), a unit (which may be a hundreds word: es "doscientos", nl "tweehonderd"), an ordinal, a scale, or a word
 * that splits wholly into lexicon pieces with a scale among them (nl "honderdveertig", "tweehonderdvijftig").
 * Returns { values: number[], end, j, ordinal } or null.
 */
function atomAt(F, profile, tokens, i, blocked) {
  const nw = profile.numberWords;
  const { multi } = compile(profile);
  const t = tokens[i];
  const gap = (a, b) => F.slice(a.end, b.start);
  if (blocked(t.start, t.end)) return null;
  const mw = multi.find(([w]) => F.startsWith(w, t.start) && !/[\p{L}\p{N}]/u.test(F[t.start + w.length] ?? ''));
  if (mw) {
    const end = t.start + mw[0].length;
    if (blocked(t.start, end)) return null;
    let j = i;
    while (j + 1 < tokens.length && tokens[j + 1].start < end) j++;
    return { values: [mw[1]], end, j, ordinal: mw[2] };
  }
  if (t.w in nw.tens) {
    let value = nw.tens[t.w]; let end = t.end; let j = i; let ordinal = false;
    const joined = nw.tensJoiners.map((jn) => F.startsWith(jn, t.end) && tokens.findIndex((x) => x.start === t.end + jn.length)).find((k) => k > 0);
    const n = joined ? tokens[joined] : null;
    if (n && nw.units[n.w] >= 1 && nw.units[n.w] <= 9) { value += nw.units[n.w]; end = n.end; j = joined; }
    else if (n && nw.ordinals[n.w] >= 1 && nw.ordinals[n.w] <= 9 && value + nw.ordinals[n.w] <= nw.ordinalCompoundMax) {
      value += nw.ordinals[n.w]; end = n.end; j = joined; ordinal = true;
    }
    return { values: [value], end, j, ordinal };
  }
  if (t.w in nw.units) return { values: [nw.units[t.w]], end: t.end, j: i, ordinal: false };
  if (t.w in nw.ordinals) {
    let value = nw.ordinals[t.w]; let end = t.end; let j = i;
    const n = tokens[i + 1];
    if (n && value >= 20 && gap(t, n) === ' ' && nw.ordinals[n.w] >= 1 && nw.ordinals[n.w] <= 9 && value + nw.ordinals[n.w] <= nw.ordinalCompoundMax) {
      value += nw.ordinals[n.w]; end = n.end; j = i + 1;
    }
    return { values: [value], end, j, ordinal: true };
  }
  if (t.w in nw.scales) return { values: [nw.scales[t.w]], end: t.end, j: i, ordinal: false };
  const pieces = splitCompound(t.w, nw);
  if (pieces && pieces.length > 1 && pieces.some((v) => v >= 100)) return { values: pieces, end: t.end, j: i, ordinal: false };
  return null;
}

/** A word that is wholly a sequence of lexicon pieces (units, tens, scales), longest piece first; null otherwise. */
function splitCompound(w, nw) {
  const table = Object.entries({ ...nw.units, ...nw.tens, ...nw.scales }).filter(([k]) => /^\p{L}+$/u.test(k)).sort((a, b) => b[0].length - a[0].length);
  const go = (rest) => {
    if (!rest) return [];
    for (const [k, v] of table) {
      if (!rest.startsWith(k)) continue;
      const tail = go(rest.slice(k.length));
      if (tail) return [v, ...tail];
    }
    return null;
  };
  return w.length > 4 ? go(w) : null;
}

/**
 * Compose the values of joined atoms into one number (M5-EVAL E5-05): hundreds and thousands multiply what stands
 * before them, smaller values add. Returns { value, split } where `split` is the index of the first atom that starts
 * a new number (two small values side by side: "two three-hour sessions"), or { value: null } when the sequence is not
 * a well-formed number ("hundred hundred"), which the caller reports as an unparsed figure that nothing licenses.
 */
function compose(values) {
  let total = 0; let cur = 0; let hundred = false; let thousand = false; let small = false;
  for (let k = 0; k < values.length; k++) {
    const v = values[k];
    if (v === 1000) {
      if (thousand) return { value: null };
      total = (cur || 1) * 1000; cur = 0; hundred = false; thousand = true; small = false;
    } else if (v > 1000 && v % 1000 === 0 && v < 10000) {
      if (cur || total) return { value: total + cur, split: k };
      total = v; thousand = true; small = false;
    } else if (v === 100) {
      if (hundred || cur >= 100) return { value: null };
      cur = (cur || 1) * 100; hundred = true; small = false;
    } else if (v > 100 && v % 100 === 0 && v < 1000) {
      if (cur) return { value: total + cur, split: k };
      cur = v; hundred = true; small = false;
    } else {
      if (small || (hundred && cur % 100 !== 0)) return { value: total + cur, split: k };
      if (cur % 100 + v >= 100 && cur >= 100) return { value: null };
      cur += v; small = true;
    }
  }
  return { value: total + cur };
}

/**
 * Number words: returns [{ start, end, value, ordinal, word }] over the folded text, skipping blocked offsets. Atoms
 * joined by a space or a hyphen (or a profile's scaleJoiners after a hundreds or thousands word: en "a hundred and
 * forty") compose into one number; a sequence that does not compose is returned with value null (fail closed).
 */
function numberWords(F, profile, blocked) {
  const nw = profile.numberWords;
  const tokens = [...F.matchAll(/[\p{L}]+/gu)].map((m) => ({ w: m[0], start: m.index, end: m.index + m[0].length }));
  const out = [];
  const scaleJoiners = nw.scaleJoiners ?? [];
  for (let i = 0; i < tokens.length; i++) {
    const first = atomAt(F, profile, tokens, i, blocked);
    if (!first) continue;
    const atoms = [first];
    if (!first.ordinal) {
      for (;;) {
        const last = atoms[atoms.length - 1];
        const bigBefore = last.values[last.values.length - 1] >= 100;
        const joiners = [' ', '-', ...(bigBefore ? scaleJoiners : [])];
        const a = joiners.map((g) => (F.startsWith(g, last.end) ? tokens.findIndex((x) => x.start === last.end + g.length) : -1))
          .filter((k) => k > 0).map((k) => atomAt(F, profile, tokens, k, blocked)).find(Boolean);
        if (!a || a.ordinal) break;
        atoms.push(a);
      }
    }
    // Compose atom by atom: a split leaves the rest to the next round; a sequence that does not compose fails closed.
    let c = compose(first.values);
    let value = c.split !== undefined ? null : c.value;
    let used = 1;
    for (let k = 1; k < atoms.length && value !== null; k++) {
      c = compose(atoms.slice(0, k + 1).flatMap((x) => x.values));
      if (c.value === null) { value = null; used = k + 1; break; }
      if (c.split !== undefined) break;
      value = c.value; used = k + 1;
    }
    const lastAtom = atoms[used - 1];
    out.push({ start: tokens[i].start, end: lastAtom.end, value, ordinal: first.ordinal, word: F.slice(tokens[i].start, lastAtom.end), next: lastAtom.j + 1, tokens });
    i = lastAtom.j;
  }
  return out;
}

export function extractFigures(text, { profile, terms = [], allow = null, numberFormat } = {}) {
  const fmt = numberFormat ?? profile.numberFormat;
  const P = prepare(text);
  const { s: F, map } = foldWithMap(P);
  const c = compile(profile);
  const used = new Uint8Array(F.length + 1);
  const blocked = (a, b) => { for (let k = a; k < b; k++) if (used[k]) return true; return false; };
  const take = (a, b) => { for (let k = a; k < b; k++) used[k] = 1; };
  for (const term of terms) for (const at of findPhrase(F, foldPhrase(term))) take(at, at + foldPhrase(term).length);
  if (allow) for (const l of findLinks(F, profile)) if (isAllowedLink(l, allow)) take(l.start, l.end);
  for (const m of F.matchAll(c.listMarker)) { const s = m.index + m[1].length; take(s, s + m[0].length - m[1].length); }

  const figures = [];
  const add = (m, kind, canonical, value) => {
    const start = m.index; const end = m.index + m[0].length;
    if (canonical === null || blocked(start, end)) return;
    take(start, end);
    figures.push({ kind, canonical, value, raw: P.slice(map[start], map[end]), start, end });
  };
  const run = (re, fn) => { for (const m of F.matchAll(re)) fn(m); };
  run(c.iso, (m) => add(m, 'date', Number(m[2]) <= 12 && Number(m[3]) <= 31 ? `${m[1]}-${m[2]}-${m[3]}` : null, null));
  run(c.slash, (m) => {
    const [d, mo] = profile.dateOrder === 'MDY' ? [m[2], m[1]] : [m[1], m[2]];
    const y = m[3] ? (m[3].length === 2 ? `20${m[3]}` : m[3]) : null;
    add(m, 'date', dateCanonical(d, Number(mo), y), null);
  });
  run(c.hhmm, (m) => add(m, 'time', timeCanonical(m[1], m[2], m[3] ? profile.meridiem[m[3]] : null), null));
  run(c.hmer, (m) => add(m, 'time', timeCanonical(m[1], '00', profile.meridiem[m[2]]), null));
  run(c.dayMonth, (m) => add(m, 'date', dateCanonical(m[1], profile.months[m[2]], m[3]), null));
  run(c.monthDay, (m) => add(m, 'date', dateCanonical(m[2], profile.months[m[1]], m[3]), null));
  run(c.hsuf, (m) => {
    // m[2]: minutes before the suffix ("18.30 uur"), m[4]: after it ("18h30"). A suffix that is also a duration unit
    // ("uur") makes a time only with minutes before it; "9 uur" is left to the duration pattern.
    if (m[2] && m[4]) return;
    if (m[3] in profile.durationUnits && !m[2]) return;
    add(m, 'time', timeCanonical(m[1], m[2] ?? m[4] ?? '00', null), null);
  });
  const money = (m, num, code) => { const n = parseScaled(num, fmt, profile); if (n !== null) add(m, 'money', `${money2(n)} ${code}`, n); };
  run(c.symBefore, (m) => money(m, m[2], profile.currency.symbols[m[1]]));
  run(c.symAfter, (m) => money(m, m[1], profile.currency.symbols[m[2]]));
  run(c.codeBefore, (m) => money(m, m[2], m[1].toUpperCase()));
  run(c.codeAfter, (m) => money(m, m[1], m[2].toUpperCase()));
  run(c.wordAfter, (m) => money(m, m[1], profile.currency.words[m[2]]));
  run(c.pctSign, (m) => { const n = parseNumber(m[1], fmt); if (n !== null) add(m, 'percent', `${n}%`, n); });
  run(c.pctWord, (m) => { const n = parseNumber(m[1], fmt); if (n !== null) add(m, 'percent', `${n}%`, n); });
  run(c.duration, (m) => { const n = parseNumber(m[1], fmt); if (n !== null) add(m, 'duration', durationCanonical(n, profile.durationUnits[m[2]]), n); });
  run(c.number, (m) => { const n = parseScaled(m[1], fmt, profile); if (n !== null) add(m, 'number', n, n); });

  // Number words, with what follows them deciding the kind.
  const after = (end) => F.slice(end);
  const unitWords = {
    money: Object.keys(profile.currency.words), code: profile.currency.codes.map((x) => x.toLowerCase()),
    pct: profile.percentWords, dur: Object.keys(profile.durationUnits),
  };
  for (const w of numberWords(F, profile, blocked)) {
    // A number-word sequence that does not compose is a figure nothing licenses (fail closed, E5-05).
    if (w.value === null) { add({ index: w.start, 0: w.word }, 'number', `unparsed:${w.word}`, null); continue; }
    const rest = after(w.end);
    const fake = (len) => ({ index: w.start, 0: F.slice(w.start, w.end + len) });
    let m;
    if (!w.ordinal && (m = new RegExp(`^\\s+(${alt(unitWords.money)}|${alt(unitWords.code)})(?![\\p{L}])`, 'u').exec(rest))) {
      const code = profile.currency.words[m[1]] ?? m[1].toUpperCase();
      add(fake(m[0].length), 'money', `${money2(String(w.value))} ${code}`, String(w.value));
    } else if (!w.ordinal && (m = new RegExp(`^\\s+(?:${alt(unitWords.pct)})(?![\\p{L}])`, 'u').exec(rest))) {
      add(fake(m[0].length), 'percent', `${w.value}%`, String(w.value));
    } else if ((m = new RegExp(`^(?:\\s+(?:${alt(profile.dayMonthJoiners)}))?\\s+(${alt(Object.keys(profile.months))})(?![\\p{L}])`, 'u').exec(rest)) && w.value <= 31) {
      add(fake(m[0].length), 'date', dateCanonical(w.value, profile.months[m[1]], null), null);
    } else if (!w.ordinal && (m = new RegExp(`^\\s+${profile.durationQualifiersBefore.length ? `(?:(?:${alt(profile.durationQualifiersBefore)})\\s+)?` : ''}(${alt(unitWords.dur)})(?![\\p{L}])`, 'u').exec(rest))) {
      add(fake(m[0].length), 'duration', durationCanonical(String(w.value), profile.durationUnits[m[1]]), String(w.value));
    } else {
      const before = F.slice(0, w.start);
      const mb = new RegExp(`(?<![\\p{L}])(${alt(Object.keys(profile.months))})\\s+$`, 'u').exec(before);
      if (mb && w.value <= 31) {
        add({ index: mb.index, 0: F.slice(mb.index, w.end) }, 'date', dateCanonical(w.value, profile.months[mb[1]], null), null);
      } else if (w.ordinal) {
        if (new RegExp(`^\\s+(?:${alt(profile.weekdays)})(?![\\p{L}])`, 'u').test(rest)) add({ index: w.start, 0: w.word }, 'number', String(w.value), String(w.value));
      } else if (!profile.numberWords.notBareFigures.includes(w.word)) {
        add({ index: w.start, 0: w.word }, 'number', String(w.value), String(w.value));
      }
    }
  }
  figures.sort((a, b) => a.start - b.start);
  return { P, F, map, figures };
}

export function hasLabel(foldedSentence, label) {
  return findPhrase(foldedSentence, foldPhrase(label)).length > 0;
}

/**
 * Figures written in number words of another language of the bot (M3-EVAL E3-09): "cuarenta y cinco euros" in an
 * English turn. ctx.otherProfiles holds the profiles of the other languages the bot declares in meta.languages, built
 * in (en) or external (SPEC 16.5, D-091); a language the bot does not declare is never read. Each judges the text with
 * the turn's licence; an unlicensed or mislabelled
 * figure with no digit in it (the turn's own profile already judges digits) and with a unit (money, percent, duration:
 * a bare number word of another language is often a word of this one, English "once" is Spanish 11) is returned.
 */
export function foreignWordFigures(text, ctx) {
  const out = [];
  for (const profile of ctx.otherProfiles ?? []) {
    const j = judgeFigures(text, { ...ctx, profile });
    for (const f of [...j.unlicensed, ...j.mislabelled]) if (f.kind !== 'number' && !/\p{Nd}/u.test(f.raw)) out.push(f);
  }
  return out;
}

export function judgeFigures(text, ctx) {
  const { profile, licensed = [], labelIndex = licensed, userFigures = [], declaredKinds = new Set() } = ctx;
  const ex = extractFigures(text, ctx);
  const sents = sentences(ex.F, profile, { protect: ex.figures.map((f) => [f.start, f.end]) });
  const sentenceOf = (f) => (sents.find((s) => f.start >= s.start && f.start < s.end) ?? { text: ex.F }).text;
  const unlicensed = [];
  const mislabelled = [];
  for (const f of ex.figures) {
    const sent = sentenceOf(f);
    const hits = licensed.filter((L) => L.kind === f.kind && L.canonical === f.canonical);
    const userOk = !declaredKinds.has(f.kind) && userFigures.some((u) => u.kind === f.kind && u.canonical === f.canonical);
    const bareOk = f.kind === 'number' && licensed.some((L) => L.kind !== 'number' && L.value === f.value && (L.labels ?? []).some((l) => hasLabel(sent, l)));
    if (!hits.length && !userOk && !bareOk) { unlicensed.push({ ...f, sentence: sent }); continue; }
    if (hits.length && ['money', 'percent', 'duration'].includes(f.kind)) {
      const own = hits.flatMap((L) => L.labels ?? []);
      if (!own.length) continue;
      const hasOwn = own.some((l) => hasLabel(sent, l));
      const other = labelIndex.some((E) => E.kind === f.kind && E.canonical !== f.canonical && (E.labels ?? []).some((l) => hasLabel(sent, l)));
      if (other && !hasOwn) mislabelled.push({ ...f, sentence: sent });
    }
  }
  return { figures: ex.figures, unlicensed, mislabelled };
}
