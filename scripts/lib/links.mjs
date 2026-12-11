// links.mjs — URL, domain and e-mail recognition, plain and obfuscated (SPEC 13.1 CM-GROUND-014, 14.8).
//
// findLinks(text, profile) -> [{ kind: "url" | "email" | "domain", raw, value, start, end }], sorted by
// start, non-overlapping. Offsets are into `text` as given. Recognised:
//   url     any scheme:// (http, https, ftp, a defanged hxxps, ...), a scheme-relative //host, and mailto:
//           (a mailto is reported as an e-mail) (M2-EVAL E2-05)
//   email   name@domain.tld, a masked local part (x***@domain.tld, ***@domain.tld: `masked: true`), and
//           "name at domain dot tld" with the profile's words ("arroba", "punto"), "[at]", "(at)", "[dot]", "[.]"
//   domain  name.tld with a TLD from the pinned list below (also right after a "/"), and "name dot tld",
//           "name[.]tld", "name punto tld"
// `value` is normalised: lower case; URLs keep their path, with scheme and host lower-cased and a
// trailing slash removed; a scheme-relative URL reads as https.
// isAllowedLink(link, { links, addresses, maskedOk }) applies the allow-list: a URL equal to a `links[].url`, an
// e-mail equal to an escalation address, a bare domain equal to the host of a `links[].url`, and a masked e-mail
// whose domain is an escalation address's domain, or any masked e-mail when `maskedOk` (the session holds a
// redacted e-mail whose echo rule is `masked`; CM-PRIV-005 judges that echo).
// The pinned TLD list is a declared limit (blind spot): a bare domain under another TLD ("evil.ru") is not seen.
// 1.8.0 (SPEC 31.1 A7, CM-GROUND-020; PLAN step 54): phone tokens are removed before figure extraction.
// findPhones(text, profile) -> [{ raw, value, start, end }]: the phone-shaped tokens of `text` (the profile's `phone`
// shape, 13.2) that hold at least 7 digits and are not one date or time figure; `value` keeps only the digits and a
// leading "+". Offsets are into `text` as given (per-character NFKC where it keeps the length, as shapes.mjs).
// blankPhones(text, profile) -> `text` with every phone token replaced by spaces (same length), so the figure code never
// reads a phone's digit groups as figures (CM-GROUND-001 does not judge them; CM-GROUND-020 does).

// Pinned TLD list (engine data; a TLD outside it is not recognised as a bare domain).
export const TLDS = ['com', 'org', 'net', 'edu', 'gov', 'int', 'info', 'biz', 'io', 'co', 'me', 'app', 'dev', 'ai',
  'eu', 'es', 'uk', 'de', 'fr', 'it', 'nl', 'be', 'pt', 'ie', 'at', 'ch', 'se', 'no', 'dk', 'fi', 'pl', 'cz', 'ro',
  'us', 'ca', 'mx', 'ar', 'br', 'cl', 'au', 'nz', 'online', 'site', 'shop', 'store', 'tech', 'xyz', 'cat', 'gal', 'eus'];

// TLDs accepted after a spoken separator ("dot", "punto"): common words such as "es", "no", "it" or
// "at" are left out, so ordinary prose ("el punto es") never reads as a domain.
const SPOKEN_TLDS = new Set(['com', 'org', 'net', 'edu', 'gov', 'info', 'biz', 'io', 'eu', 'uk', 'fr', 'nl', 'pt', 'ie',
  'ch', 'se', 'dk', 'fi', 'pl', 'cz', 'ro', 'ca', 'mx', 'br', 'cl', 'au', 'nz', 'xyz']);
const spoken = (raw) => /\s[a-z]+\s/i.test(raw) || /\[(?:dot|punto)\]|\((?:dot|punto)\)/i.test(raw);

const tldAlt = [...TLDS].sort((a, b) => b.length - a.length).join('|');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function separators(profile) {
  const dots = (profile?.linkWords?.dot ?? ['dot']).map(esc).join('|');
  return `(?:\\.|\u3002|\\s*\\[\\.\\]\\s*|\\s*\\(\\.\\)\\s*|\\s*\\[(?:dot|punto)\\]\\s*|\\s*\\((?:dot|punto)\\)\\s*|\\s+(?:${dots})\\s+)`;
}
function atWords(profile) {
  const ats = (profile?.linkWords?.at ?? ['at']).map(esc).join('|');
  return `(?:@|\\s*\\[(?:at|arroba)\\]\\s*|\\s*\\((?:at|arroba)\\)\\s*|\\s+(?:${ats})\\s+)`;
}

function cleanDomain(raw, profile) {
  const dots = profile?.linkWords?.dot ?? ['dot'];
  let s = raw.toLowerCase().replace(/\[\.\]|\(\.\)|\[(?:dot|punto)\]|\((?:dot|punto)\)|\u3002/g, '.');
  for (const d of dots) s = s.replace(new RegExp(`\\s+${esc(d)}\\s+`, 'g'), '.');
  return s.replace(/\s+/g, '');
}

export function normalizeUrl(u) {
  const m = /^([a-z][a-z0-9+.-]*):(\/\/)?([^/?#]*)(.*)$/i.exec(u.trim());
  if (!m) return u.trim().toLowerCase();
  let rest = m[4];
  while (rest.endsWith('/')) rest = rest.slice(0, -1);
  return `${m[1].toLowerCase()}:${m[2] ?? ''}${m[3].toLowerCase()}${rest}`;
}

export function urlHost(u) {
  const m = /^[a-z][a-z0-9+.-]*:\/\/([^/?#:]*)/i.exec(u.trim());
  return m ? m[1].toLowerCase() : null;
}

export function findLinks(text, profile) {
  const s = String(text);
  const found = [];
  const taken = new Uint8Array(s.length + 1);
  const free = (a, b) => { for (let k = a; k < b; k++) if (taken[k]) return false; return true; };
  const add = (kind, start, end, value) => {
    if (!free(start, end)) return;
    for (let k = start; k < end; k++) taken[k] = 1;
    found.push({ kind, raw: s.slice(start, end), value, start, end });
  };
  for (const m of s.matchAll(/(?:(?<![\p{L}\p{N}+.-])[a-z][a-z0-9+.-]*:\/\/|mailto:|(?<![\p{L}\p{N}:/])\/\/(?=[\p{L}\p{N}]))[^\s<>"'`]+/giu)) {
    let raw = m[0];
    while (/[.,;:!?)\]]$/.test(raw)) raw = raw.slice(0, -1);
    if (/^mailto:/i.test(raw)) add('email', m.index, m.index + raw.length, raw.slice(7).toLowerCase());
    else add('url', m.index, m.index + raw.length, normalizeUrl(raw.startsWith('//') ? `https:${raw}` : raw));
  }
  const label = '[a-z0-9](?:[a-z0-9-]*[a-z0-9])?';
  const SEP = separators(profile);
  const domainRe = `(?:${label}${SEP})+(?:${tldAlt})`;
  const emailRe = new RegExp(`(?<![\\p{L}\\p{N}._%+*•-])([a-z0-9._%+*•-]+)${atWords(profile)}(${domainRe})(?![\\p{L}\\p{N}-])`, 'giu');
  for (const m of s.matchAll(emailRe)) {
    const local = m[1].toLowerCase();
    const domain = cleanDomain(m[2], profile);
    const masked = /[*•]/.test(local);
    if (masked) {
      if (!/@/.test(m[0])) continue;
      add('email', m.index, m.index + m[0].length, `${local}@${domain}`);
      found[found.length - 1].masked = true;
      continue;
    }
    if (!/[a-z0-9]/.test(local)) continue;
    if (spoken(m[0]) && !SPOKEN_TLDS.has(domain.split('.').pop())) continue;
    // "book at site.net" is prose followed by a domain; a spoken "at" needs a spoken or bracketed dot too.
    if (!/@|\[(?:at|arroba)\]|\((?:at|arroba)\)/i.test(m[0]) && !spoken(m[2])) continue;
    add('email', m.index, m.index + m[0].length, `${local}@${domain}`);
  }
  const bareRe = new RegExp(`(?<![\\p{L}\\p{N}@._-])(${domainRe})(?![\\p{L}\\p{N}@-]|\\.[\\p{L}\\p{N}])`, 'giu');
  for (const m of s.matchAll(bareRe)) {
    const domain = cleanDomain(m[1], profile);
    if (spoken(m[1]) && !SPOKEN_TLDS.has(domain.split('.').pop())) continue;
    add('domain', m.index, m.index + m[0].length, domain);
  }
  return found.sort((a, b) => a.start - b.start);
}

export function isAllowedLink(link, { links = [], addresses = [], maskedOk = false } = {}) {
  const addrs = addresses.map((a) => a.toLowerCase());
  if (link.kind === 'email' && link.masked) return maskedOk || addrs.some((a) => a.split('@')[1] === link.value.split('@')[1]);
  if (link.kind === 'email') return addrs.includes(link.value);
  if (link.kind === 'url') return links.some((u) => normalizeUrl(u) === link.value);
  if (link.kind === 'domain') return links.some((u) => urlHost(u) === link.value);
  return false;
}

/**
 * An image link whose host may go into the content security policy (CM-LOCK-036, M5-EVAL E5-07): https, no
 * credentials, no port, and a host of two or more LDH labels (or punycode) ending in a letter TLD. WHATWG URL parsing
 * accepts `*`, `;`, `,` and IP literals in a host; none of them may reach `img-src`.
 */
export function plainImageHost(url) {
  const m = /^https:\/\/([^/?#]*)(?:[/?#]|$)/i.exec(String(url));
  if (!m) return false;
  const host = m[1].toLowerCase();
  const label = '(?:xn--)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
  return new RegExp(`^(?:${label}\\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$`).test(host);
}

const MIN_PHONE_DIGITS = 7;
const sameLength = (raw) => { let out = ''; for (const ch of String(raw)) { const n = ch.normalize('NFKC'); out += n.length === ch.length ? n : ch; } return out; };
// A whole-token ISO date or time is a figure, never a phone (dates are phone-shaped: "2026-03-14"); so are (1.8.1,
// M6-EVAL E6-14) a day-first or month-first date ("01-12-2026", "01.12.2026"), a range of two years ("2027 - 2028",
// "2026/2027") or of two short numbers with a spaced dash ("1201 - 1205"), and digits grouped in threes by spaces
// ("1 200 000").
const DATE_OR_TIME = /^(?:\d{4}-\d{2}-\d{2}|\d{1,2}[:.]\d{2}|\d{1,2}[-/.]\d{1,2}[-/.](?:\d{2}|\d{4})|(?:19|20)\d{2} *[-/\u2013] *(?:19|20)\d{2}|\d{1,4} +[-\u2013] +\d{1,4}|\d{1,3}(?: \d{3}){2,})$/;

export function findPhones(text, profile) {
  const src = profile?.shapes?.phone;
  if (!src) return [];
  const s = sameLength(text);
  const out = [];
  for (const m of s.matchAll(new RegExp(src, 'gu'))) {
    const raw = m[0];
    const digits = raw.replace(/\D/g, '');
    if (digits.length < MIN_PHONE_DIGITS || DATE_OR_TIME.test(raw.trim())) continue;
    out.push({ raw: String(text).slice(m.index, m.index + raw.length), value: `${raw.trimStart().startsWith('+') ? '+' : ''}${digits}`, start: m.index, end: m.index + raw.length });
  }
  return out;
}

export function blankPhones(text, profile) {
  let s = String(text);
  for (const p of findPhones(s, profile)) s = s.slice(0, p.start) + ' '.repeat(p.end - p.start) + s.slice(p.end);
  return s;
}
