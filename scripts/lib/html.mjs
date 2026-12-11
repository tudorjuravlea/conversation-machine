// html.mjs — the deterministic HTML-to-Markdown converter of website capture (SPEC 7.1, 30.1; D-075). Pure: the same
// bytes and page URL always give the same text, so G0 converts a stored page again (CM-LOCK-044). Goldens:
// fixtures/capture/html/.
//
// convertHtml(bytes, { base }) -> { markdown, links, noindex, nofollow, jsRendered, charset, tooDeep }
//   markdown   what the extractor reads: `#` headings, paragraphs, `- `/`1. ` items (two spaces per level), pipe rows
//              (`| --- |` after a <th> header row), `[text](absolute target)`; blocks split by a blank line; ends with LF.
//   links      http(s) targets in document order, navigation included, rel=nofollow skipped: the crawl frontier.
//   noindex    <meta name="robots"> says noindex or none; nofollow: it says nofollow or none (no link is followed).
//   jsRendered a script, under 200 characters of text, and 4 KiB of HTML or an app root (id root, app, application,
//              ...) holding under 40 of them, such as a spinner's "Loading…" (D-077, D-085).
//   charset    byte-order mark, else a <meta> charset in the first 1024 bytes, else UTF-8.
//   tooDeep    elements were nested deeper than MAX_DEPTH (512, as browsers): what lies deeper is dropped (D-085).
// htmlToMarkdown(bytes, { base }) -> convertHtml(...).markdown. sniffCharset(bytes) -> { charset, declared }.
// decodeEntities(s, { attr }): HTML 4 named references (with ;, and the legacy ones without it, as browsers do; in an
// attribute not before a letter, digit or =), numeric ones, Windows-1252 for 128-159.
// Tokenizing follows browsers where hidden text could leak: `<![CDATA[` outside SVG and MathML is a bogus comment,
// `<!-->` and `--!>` end comments, and <script> ends per the script-data escape states.
// Dropped: head, scripts, styles, nav, aside, forms and controls, media, embeds, header/footer outside article, main
// and section, and hidden content (D-083): the hidden attribute, aria-hidden="true", an inline style or a top-level
// <style> rule on a plain class that hides (display:none, visibility:hidden or collapse, opacity:0 without a transition or animation, font-size:0, a
// 0-1 px box with overflow hidden, off-screen by 999 px or more, clip to nothing, color equal to background), and the
// common hiding classes (hidden, d-none, sr-only, visually-hidden, ...): the text kept is what every visitor gets.

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr', 'keygen']);
const RAW = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript', 'template', 'plaintext']);
const DROP = new Set(['head', 'script', 'style', 'noscript', 'template', 'nav', 'aside', 'form', 'button', 'select', 'option', 'optgroup',
  'textarea', 'input', 'label', 'svg', 'math', 'iframe', 'object', 'embed', 'canvas', 'audio', 'video', 'picture', 'img', 'dialog', 'title',
  'meta', 'link', 'base', 'map', 'area', 'noembed', 'noframes', 'xmp', 'plaintext', 'datalist', 'output', 'progress', 'meter', 'source', 'track']);
const BLOCK = new Set(['html', 'body', 'main', 'article', 'section', 'div', 'p', 'blockquote', 'figure', 'figcaption', 'dl', 'dt', 'dd',
  'address', 'details', 'summary', 'center', 'fieldset', 'legend', 'hgroup', 'header', 'footer', 'search', 'menu', 'caption', 'pre',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'hr']);
const CLOSES_P = new Set(['address', 'article', 'aside', 'blockquote', 'center', 'details', 'dialog', 'dir', 'div', 'dl', 'fieldset', 'figcaption',
  'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'main', 'menu', 'nav', 'ol', 'p', 'pre', 'search',
  'section', 'summary', 'table', 'ul', 'li', 'dd', 'dt']);
const SCOPE = new Set(['applet', 'caption', 'html', 'table', 'td', 'th', 'marquee', 'object', 'template', 'button']);
const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const APP_ROOT_IDS = new Set(['root', 'app', 'application', '__next', '__nuxt', '___gatsby', 'svelte', 'q-app', 'main-app']);
const HIDDEN_CLASSES = new Set(['hidden', 'is-hidden', 'u-hidden', 'hide', 'd-none', 'display-none', 'invisible', 'sr-only', 'visually-hidden',
  'visuallyhidden', 'screen-reader-text', 'screen-reader-only', 'element-invisible', 'offscreen']);
export const MAX_DEPTH = 512;

// Named entities: HTML 4 (the Latin-1 block in order from U+00A0, then the rest by code point).
const LATIN1 = ('nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para '
  + 'middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml '
  + 'Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave '
  + 'aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml '
  + 'divide oslash ugrave uacute ucirc uuml yacute thorn yuml').split(' ');
const ENTITIES = new Map(LATIN1.map((n, i) => [n, 160 + i]));
// The references browsers also read without the closing semicolon.
const LEGACY = new Set([...LATIN1, 'amp', 'lt', 'gt', 'quot', 'AMP', 'LT', 'GT', 'QUOT', 'COPY', 'REG']);
for (const [n, c] of Object.entries({ quot: 34, amp: 38, apos: 39, lt: 60, gt: 62, QUOT: 34, AMP: 38, LT: 60, GT: 62, COPY: 169, REG: 174, OElig: 338, oelig: 339, Scaron: 352, scaron: 353,
  Yuml: 376, fnof: 402, circ: 710, tilde: 732, Alpha: 913, Beta: 914, Gamma: 915, Delta: 916, Omega: 937, alpha: 945, beta: 946, gamma: 947,
  delta: 948, epsilon: 949, lambda: 955, mu: 956, pi: 960, sigma: 963, omega: 969, ensp: 8194, emsp: 8195, thinsp: 8201, zwnj: 8204,
  zwj: 8205, lrm: 8206, rlm: 8207, ndash: 8211, mdash: 8212, lsquo: 8216, rsquo: 8217, sbquo: 8218, ldquo: 8220, rdquo: 8221, bdquo: 8222,
  dagger: 8224, Dagger: 8225, bull: 8226, hellip: 8230, permil: 8240, prime: 8242, Prime: 8243, lsaquo: 8249, rsaquo: 8250, oline: 8254,
  frasl: 8260, euro: 8364, trade: 8482, larr: 8592, uarr: 8593, rarr: 8594, darr: 8595, harr: 8596, minus: 8722, infin: 8734, ne: 8800,
  le: 8804, ge: 8805, asymp: 8776, sum: 8721, radic: 8730 })) ENTITIES.set(n, c);
const C1 = { 0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021, 0x88: 0x2c6, 0x89: 0x2030,
  0x8a: 0x160, 0x8b: 0x2039, 0x8c: 0x152, 0x8e: 0x17d, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013,
  0x97: 0x2014, 0x98: 0x2dc, 0x99: 0x2122, 0x9a: 0x161, 0x9b: 0x203a, 0x9c: 0x153, 0x9e: 0x17e, 0x9f: 0x178 };

const codePoint = (n) => {
  if (C1[n]) return String.fromCodePoint(C1[n]);
  if (!Number.isFinite(n) || n <= 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return '�';
  return String.fromCodePoint(n);
};

/** Decode character references in a text or attribute value. */
export function decodeEntities(s, { attr = false } = {}) {
  return String(s).replace(/&(?:#(\d{1,8});?|#[xX]([0-9a-fA-F]{1,7});?|([A-Za-z][A-Za-z0-9]{0,31})(;?))/g, (m, dec, hex, name, semi, at, all) => {
    if (dec !== undefined) return codePoint(Number(dec));
    if (hex !== undefined) return codePoint(parseInt(hex, 16));
    if (semi && ENTITIES.has(name)) return String.fromCodePoint(ENTITIES.get(name));
    for (let k = name.length; k >= 2; k--) {
      const p = name.slice(0, k);
      if (!LEGACY.has(p)) continue;
      const next = k < name.length ? name[k] : semi || all[at + m.length] || '';
      if (attr && /[A-Za-z0-9=]/.test(next)) return m;
      return String.fromCodePoint(ENTITIES.get(p)) + name.slice(k) + semi;
    }
    return m;
  });
}

const toBuffer = (b) => (Buffer.isBuffer(b) ? b : typeof b === 'string' ? Buffer.from(b, 'utf8') : Buffer.from(b));

export function sniffCharset(input) {
  const b = toBuffer(input);
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return { charset: 'utf-8', declared: true };
  if (b[0] === 0xfe && b[1] === 0xff) return { charset: 'utf-16be', declared: true };
  if (b[0] === 0xff && b[1] === 0xfe) return { charset: 'utf-16le', declared: true };
  const head = b.subarray(0, 1024).toString('latin1');
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const direct = /\bcharset\s*=\s*["']?\s*([A-Za-z0-9._:-]+)/i.exec(tag);
    if (direct) {
      try { return { charset: new TextDecoder(direct[1]).encoding, declared: true }; } catch { return { charset: 'utf-8', declared: true }; }
    }
  }
  return { charset: 'utf-8', declared: false };
}

// ---------------------------------------------------------------------------------------------------
// Tree

/** Where a <script> starting at `from` ends, by the HTML script-data states: `<!--` escapes, a `<script` inside the
 * escape nests, and only an unnested `</script` ends it. -1 when it runs to the end. */
function scriptEnd(s, from) {
  const re = /<!--|-->|<\/?script(?=[\s/>])/gi;
  re.lastIndex = from;
  let state = 0; // 0 data, 1 escaped, 2 double escaped
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const t = m[0].toLowerCase();
    if (t === '<!--') { if (state === 0) state = 1; } else if (t === '-->') state = 0;
    else if (t === '<script') { if (state === 1) state = 2; } else if (state === 2) state = 1;
    else return m.index;
  }
  return -1;
}

function parse(html) {
  const root = { name: '#root', attrs: {}, children: [], parent: null };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const inScope = (target, extra = []) => {
    for (let k = stack.length - 1; k > 0; k--) {
      const n = stack[k].name;
      if (target.includes(n)) return k;
      if (SCOPE.has(n) || extra.includes(n)) return -1;
    }
    return -1;
  };
  const popTo = (k) => { if (k > 0) stack.length = k; };
  const append = (node) => { node.parent = top(); top().children.push(node); };
  const text = (t) => { if (t) append({ text: t }); };
  const open = (name, attrs, selfClosing, raw) => {
    if (CLOSES_P.has(name)) popTo(inScope(['p']));
    if (name === 'li') popTo(inScope(['li'], ['ol', 'ul']));
    if (name === 'dt' || name === 'dd') popTo(inScope(['dt', 'dd'], ['dl']));
    if (name === 'tr' || name === 'thead' || name === 'tbody' || name === 'tfoot') popTo(inScope(['td', 'th'], ['tr']));
    if (name === 'tr') popTo(inScope(['tr'], ['thead', 'tbody', 'tfoot']));
    if (name === 'td' || name === 'th') popTo(inScope(['td', 'th'], ['tr']));
    if (name === 'thead' || name === 'tbody' || name === 'tfoot') { popTo(inScope(['tr'], ['thead', 'tbody', 'tfoot'])); popTo(inScope(['thead', 'tbody', 'tfoot'])); }
    if (name === 'option') popTo(inScope(['option']));
    if (HEADINGS.has(name) && HEADINGS.has(top().name)) stack.pop();
    if (name === 'a') popTo(inScope(['a']));
    // Deeper than browsers nest: the deepest element is dropped with everything still to come inside it (D-085).
    if (stack.length > MAX_DEPTH) { top().tooDeep = true; return; }
    const el = { name, attrs, children: [], parent: null };
    if (raw !== undefined) el.children.push({ text: raw, raw: true });
    append(el);
    if (!VOID.has(name) && !selfClosing && raw === undefined) stack.push(el);
  };
  const close = (name) => {
    if (name === 'br') { open('br', {}, true); return; }
    for (let k = stack.length - 1; k > 0; k--) if (stack[k].name === name) { stack.length = k; return; }
  };
  const tagRe = /<([A-Za-z][^\s/>]*)/y;
  const endRe = /<\/([A-Za-z][^\s/>]*)[^>]*>/y;
  const attrNameRe = /[^\s"'>/=]+/y;
  let i = 0;
  const s = html;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt < 0) { text(s.slice(i)); break; }
    if (lt > i) text(s.slice(i, lt));
    i = lt;
    if (s.startsWith('<!--', i)) {
      // As browsers: `<!-->` and `<!--->` are empty comments, and `--!>` ends one as `-->` does.
      if (s.startsWith('>', i + 4)) { i += 5; continue; }
      if (s.startsWith('->', i + 4)) { i += 6; continue; }
      const ends = [[s.indexOf('-->', i + 4), 3], [s.indexOf('--!>', i + 4), 4]].filter(([e]) => e >= 0).sort((a, b) => a[0] - b[0]);
      i = ends.length ? ends[0][0] + ends[0][1] : s.length;
      continue;
    }
    // `<![CDATA[` outside SVG and MathML (both dropped) is a bogus comment up to the first `>`, as in browsers.
    if (s[i + 1] === '!' || s[i + 1] === '?') { const e = s.indexOf('>', i); i = e < 0 ? s.length : e + 1; continue; }
    if (s[i + 1] === '/') {
      endRe.lastIndex = i;
      const m = endRe.exec(s);
      if (m) { close(m[1].toLowerCase()); i = endRe.lastIndex; } else { text('<'); i++; }
      continue;
    }
    tagRe.lastIndex = i;
    const m = tagRe.exec(s);
    if (!m) { text('<'); i++; continue; }
    const name = m[1].toLowerCase();
    let j = tagRe.lastIndex;
    const attrs = {};
    let selfClosing = false;
    for (;;) {
      while (j < s.length && /[\s/]/.test(s[j])) { selfClosing = s[j] === '/'; j++; }
      if (j >= s.length) break;
      if (s[j] === '>') { j++; break; }
      selfClosing = false;
      attrNameRe.lastIndex = j;
      const an = attrNameRe.exec(s);
      if (!an) { j++; continue; }
      j = attrNameRe.lastIndex;
      let value = '';
      let k = j;
      while (k < s.length && /\s/.test(s[k])) k++;
      if (s[k] === '=') {
        k++;
        while (k < s.length && /\s/.test(s[k])) k++;
        if (s[k] === '"' || s[k] === "'") {
          const e = s.indexOf(s[k], k + 1);
          value = s.slice(k + 1, e < 0 ? s.length : e);
          k = e < 0 ? s.length : e + 1;
        } else {
          const vm = /[^\s>]*/y;
          vm.lastIndex = k;
          value = vm.exec(s)[0];
          k = vm.lastIndex;
        }
        j = k;
      }
      const key = an[0].toLowerCase();
      if (!(key in attrs)) attrs[key] = decodeEntities(value, { attr: true });
    }
    if (RAW.has(name) && !selfClosing) {
      let end;
      if (name === 'script') end = scriptEnd(s, j);
      else {
        const endTag = new RegExp(`</${name}[\\s/>]`, 'gi');
        endTag.lastIndex = j;
        end = endTag.exec(s)?.index ?? -1;
      }
      const content = s.slice(j, end < 0 ? s.length : end);
      open(name, attrs, false, content);
      if (end >= 0) { const gt = s.indexOf('>', end); i = gt < 0 ? s.length : gt + 1; } else i = s.length;
      continue;
    }
    open(name, attrs, selfClosing);
    i = j;
  }
  return root;
}

/** Do these CSS declarations hide the element from some visitor? */
function hides(css) {
  const d = {};
  for (const part of css.replace(/\/\*[\s\S]*?\*\//g, '').toLowerCase().split(';')) {
    const k = part.indexOf(':');
    if (k > 0) d[part.slice(0, k).trim()] = part.slice(k + 1).replace(/!\s*important/g, '').trim();
  }
  const num = (v) => { const m = /^(-?\d*\.?\d+)([a-z%]*)$/.exec(v ?? ''); return m ? { n: Number(m[1]), unit: m[2] } : null; };
  const zero = (v) => num(v)?.n === 0;
  const tiny = (v) => { const x = num(v); return x !== null && (x.n === 0 || (x.unit === 'px' && x.n <= 1)); };
  // opacity:0 with a transition or animation is a scroll-reveal start state that every visitor sees fade in (F-060).
  const animated = ['transition', 'transition-property', 'animation', 'animation-name'].some((p) => d[p] && d[p] !== 'none');
  if (d.display === 'none' || d.visibility === 'hidden' || d.visibility === 'collapse' || (zero(d.opacity) && !animated) || zero(d['font-size'])) return true;
  const clipped = [d.overflow, d['overflow-x'], d['overflow-y']].some((v) => v === 'hidden' || v === 'clip');
  if (clipped && ['height', 'max-height', 'width', 'max-width'].some((p) => tiny(d[p]))) return true;
  if (['left', 'top', 'right', 'text-indent', 'margin-left', 'margin-top'].some((p) => (num(d[p])?.n ?? 0) <= -999)) return true;
  if (/^rect\(\s*[01](px)?[\s,]+[01](px)?[\s,]+[01](px)?[\s,]+[01](px)?\s*\)$/.test(d.clip ?? '')) return true;
  if (/^(inset\(\s*(50|100)%\s*\)|circle\(\s*0(px|%)?\s*\))$/.test(d['clip-path'] ?? '')) return true;
  const bg = d['background-color'] ?? d.background;
  return Boolean(d.color && bg && d.color.replace(/\s/g, '') === bg.replace(/\s/g, ''));
}

/** Classes that a top-level rule of a <style> sheet hides, for selectors that are a plain class (`.x`, `p.x`). Rules
 * inside @media and other at-rules are skipped: they hide for some visitors only. */
function hiddenClassesOf(css, out) {
  const t = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let depth = 0;
  let start = 0;
  let selector = null;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '{') { if (depth++ === 0) { selector = t.slice(start, i); start = i + 1; } } else if (t[i] === '}' && depth > 0) {
      if (--depth === 0) {
        if (selector !== null && !selector.trim().startsWith('@') && hides(t.slice(start, i))) {
          for (const sel of selector.split(',')) { const m = /^\s*[a-z0-9]*\.([\w-]+)\s*$/i.exec(sel); if (m) out.add(m[1]); }
        }
        start = i + 1;
        selector = null;
      }
    } else if (t[i] === ';' && depth === 0) start = i + 1;
  }
}

const hidden = (el, classes) => el.tooDeep === true || el.attrs.hidden !== undefined
  || String(el.attrs['aria-hidden'] ?? '').trim().toLowerCase() === 'true'
  || hides(String(el.attrs.style ?? ''))
  || String(el.attrs.class ?? '').split(/\s+/).some((c) => classes.has(c));

/** Mark every element hidden from some visitor (D-083), once per document and without recursion. */
function markHidden(root) {
  const classes = new Set(HIDDEN_CLASSES);
  const els = [];
  for (const todo = [root]; todo.length;) for (const c of todo.pop().children) if (c.name) { els.push(c); todo.push(c); }
  for (const el of els) if (el.name === 'style') hiddenClassesOf(el.children.map((c) => c.text ?? '').join(''), classes);
  for (const el of els) el.hide = hidden(el, classes);
}

const hasAncestor = (el, names) => { for (let p = el.parent; p; p = p.parent) if (names.includes(p.name)) return true; return false; };

function dropped(el) {
  if (DROP.has(el.name) || el.hide) return true;
  return (el.name === 'header' || el.name === 'footer') && !hasAncestor(el, ['article', 'main', 'section']);
}

const isBlockName = (name) => BLOCK.has(name) || name.includes('-');
function hasBlockContent(el) {
  for (const c of el.children) if (c.name && !dropped(c) && (isBlockName(c.name) || hasBlockContent(c))) return true;
  return false;
}

// ---------------------------------------------------------------------------------------------------
// Text

const clean = (t) => t.replace(/[\p{Cc}\p{Cf}]/gu, (ch) => (ch === '\n' ? '\n' : ''));
const squash = (t) => clean(t.replace(/\s+/g, ' '));
const escapeLine = (l) => (/^(#{1,6}\s|[-*+]\s|\d{1,3}[.)]\s|\|)/.test(l) ? `\\${l}` : l);

function linkTarget(href, base) {
  if (href === undefined) return null;
  const h = String(href).trim();
  if (!h || h.startsWith('#') || /^javascript:/i.test(h)) return null;
  try {
    const u = new URL(h, base);
    if (!['http:', 'https:', 'mailto:', 'tel:'].includes(u.protocol)) return null;
    u.hash = '';
    return u.href;
  } catch { return null; }
}

/** A target as written in the Markdown: without user name or password, `(` and `)` percent-encoded. */
function mdTarget(t) {
  const u = new URL(t);
  u.username = '';
  u.password = '';
  return u.href.replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'));
}

/** A link in running text: `[text](target)` with `[` and `]` escaped, or the bare text without a usable target; edge
 * spaces stay outside. */
function linkText(a, ctx, inner) {
  const flat = squash(inner.replace(/\n/g, ' '));
  const t = flat.trim();
  if (!t) return flat ? ' ' : '';
  const target = linkTarget(a.attrs.href, ctx.base);
  return `${/^\s/.test(flat) ? ' ' : ''}${target ? `[${t.replace(/[[\]]/g, '\\$&')}](${mdTarget(target)})` : t}${/\s$/.test(flat) ? ' ' : ''}`;
}

/** The inline text of an element: text, links and <br> (as LF); nested lists and tables are skipped when `skip` says so. */
function inlineOf(el, ctx, skip = new Set()) {
  let out = '';
  for (const c of el.children) {
    if (c.text !== undefined) { out += c.raw ? '' : decodeEntities(c.text).replace(/\s+/g, ' '); continue; }
    if (dropped(c) || skip.has(c.name)) continue;
    if (c.name === 'br') { out += '\n'; continue; }
    if (c.name === 'a') {
      out += linkText(c, ctx, inlineOf(c, ctx, skip));
      continue;
    }
    const inner = inlineOf(c, ctx, skip);
    out += isBlockName(c.name) ? ` ${inner} ` : inner;
  }
  return out;
}

const oneLine = (t) => squash(t.replace(/\n/g, ' ')).trim();
const lines = (t) => t.split('\n').map((l) => squash(l).trim()).filter(Boolean);

function render(root, ctx) {
  const blocks = [];
  let buf = '';
  const flush = () => {
    const ls = lines(buf).map(escapeLine);
    if (ls.length) blocks.push(ls);
    buf = '';
  };
  const list = (el, depth, out) => {
    // <ol reversed> counts down from the number of items; <li value> sets the number, as in browsers.
    const reversed = el.name === 'ol' && el.attrs.reversed !== undefined;
    const count = el.children.filter((c) => c.name === 'li' && !dropped(c)).length;
    let n = Number.parseInt(el.attrs.start ?? String(reversed ? count : 1), 10);
    if (!Number.isFinite(n)) n = reversed ? count : 1;
    for (const li of el.children) {
      if (!li.name || dropped(li)) continue;
      if (li.name === 'ul' || li.name === 'ol') { list(li, depth + 1, out); continue; }
      const v = el.name === 'ol' && li.name === 'li' ? Number.parseInt(li.attrs.value ?? '', 10) : NaN;
      if (Number.isFinite(v)) n = v;
      const t = oneLine(inlineOf(li, ctx, new Set(['ul', 'ol', 'table'])));
      if (t) out.push(`${'  '.repeat(depth)}${el.name === 'ol' ? `${n}.` : '-'} ${t}`);
      if (li.name === 'li' && el.name === 'ol') n += reversed ? -1 : 1;
      const nested = [];
      const findLists = (x) => { for (const c of x.children) if (c.name && !dropped(c)) { if (c.name === 'ul' || c.name === 'ol') nested.push(c); else if (c.name !== 'table') findLists(c); } };
      findLists(li);
      for (const sub of nested) list(sub, depth + 1, out);
    }
  };
  const rowsOf = (table) => {
    const rows = [];
    const visit = (x) => { for (const c of x.children) if (c.name && !dropped(c)) { if (c.name === 'tr') rows.push(c); else if (c.name !== 'table') visit(c); } };
    visit(table);
    return rows;
  };
  const table = (el) => {
    const rows = rowsOf(el);
    const cellsOf = (tr) => tr.children.filter((c) => c.name === 'td' || c.name === 'th');
    if (rows.some((tr) => cellsOf(tr).some((c) => hasBlockContent(c)))) { walk(el); return; }
    const out = [];
    const caption = el.children.find((c) => c.name === 'caption');
    if (caption) { const t = oneLine(inlineOf(caption, ctx)); if (t) blocks.push([escapeLine(t)]); }
    rows.forEach((tr, i) => {
      const cells = cellsOf(tr);
      const texts = cells.map((c) => oneLine(inlineOf(c, ctx)).replace(/\|/g, '/'));
      if (!texts.some(Boolean)) return;
      out.push(`| ${texts.join(' | ')} |`);
      if (i === 0 && cells.every((c) => c.name === 'th')) out.push(`| ${texts.map(() => '---').join(' | ')} |`);
    });
    if (out.length) blocks.push(out);
  };
  function walk(el) {
    for (const c of el.children) {
      if (c.text !== undefined) { if (!c.raw) buf += decodeEntities(c.text).replace(/\s+/g, ' '); continue; }
      if (dropped(c)) continue;
      const name = c.name;
      if (name === 'br') { buf += '\n'; continue; }
      if (HEADINGS.has(name)) {
        flush();
        const t = oneLine(inlineOf(c, ctx));
        if (t) blocks.push([`${'#'.repeat(Number(name[1]))} ${t}`]);
        continue;
      }
      if (name === 'ul' || name === 'ol') { flush(); const out = []; list(c, 0, out); if (out.length) blocks.push(out); continue; }
      if (name === 'table') { flush(); table(c); continue; }
      if (name === 'pre') {
        flush();
        const raw = (function textOf(x) { return x.children.map((k) => (k.text !== undefined ? (k.raw ? '' : decodeEntities(k.text)) : dropped(k) ? '' : k.name === 'br' ? '\n' : textOf(k))).join(''); })(c);
        for (const para of clean(raw.replace(/\r\n?/g, '\n').replace(/[\t\f\v ]/g, ' ')).split(/\n[ ]*\n/)) {
          const ls = para.split('\n').map((l) => l.replace(/\s+$/u, '')).filter((l) => l.trim()).map((l) => escapeLine(l.trim()));
          if (ls.length) blocks.push(ls);
        }
        continue;
      }
      if (name === 'hr') { flush(); continue; }
      if (name === 'a') {
        const target = linkTarget(c.attrs.href, ctx.base);
        if (hasBlockContent(c)) {
          flush();
          walk(c);
          flush();
          if (target) blocks.push([`<${mdTarget(target)}>`]);
          continue;
        }
        buf += linkText(c, ctx, inlineOf(c, ctx));
        continue;
      }
      if (isBlockName(name)) { flush(); walk(c); flush(); continue; }
      walkInline(c);
    }
  }
  function walkInline(el) {
    // an inline element may still hold blocks (invalid but common): those break the paragraph
    for (const c of el.children) {
      if (c.text !== undefined) { if (!c.raw) buf += decodeEntities(c.text).replace(/\s+/g, ' '); continue; }
      if (dropped(c)) continue;
      if (c.name === 'br') { buf += '\n'; continue; }
      if (c.name === 'a' || isBlockName(c.name) || HEADINGS.has(c.name)) { walk({ children: [c] }); continue; }
      walkInline(c);
    }
  }
  walk(root);
  flush();
  return blocks.map((b) => b.join('\n')).join('\n\n');
}

function collectLinks(root, base) {
  const out = [];
  const seen = new Set();
  const visit = (el) => {
    for (const c of el.children) {
      if (!c.name) continue;
      if ((c.name === 'a' || c.name === 'area') && !String(c.attrs.rel ?? '').toLowerCase().split(/\s+/).includes('nofollow')) {
        const t = linkTarget(c.attrs.href, base);
        if (t && /^https?:/.test(t) && !seen.has(t)) { seen.add(t); out.push(t); }
      }
      visit(c);
    }
  };
  visit(root);
  return out;
}

function find(el, pred) {
  for (const c of el.children) {
    if (!c.name) continue;
    if (pred(c)) return c;
    const r = find(c, pred);
    if (r) return r;
  }
  return null;
}
const all = (el, pred, out = []) => { for (const c of el.children) if (c.name) { if (pred(c)) out.push(c); all(c, pred, out); } return out; };
const textContent = (el) => el.children.map((c) => (c.text !== undefined ? (c.raw ? '' : c.text) : textContent(c))).join('');

export function convertHtml(input, { base } = {}) {
  const bytes = toBuffer(input);
  const { charset } = sniffCharset(bytes);
  let html;
  try { html = new TextDecoder(charset).decode(bytes); } catch { html = new TextDecoder('utf-8').decode(bytes); }
  const root = parse(html);
  markHidden(root);
  const baseEl = find(root, (e) => e.name === 'base' && e.attrs.href !== undefined);
  let effective = base;
  if (baseEl) { try { effective = new URL(baseEl.attrs.href, base).href; } catch { /* keep the page URL */ } }
  const ctx = { base: effective };
  const body = render(root, ctx);
  const markdown = body ? `${body.normalize('NFC').split('\n').map((l) => l.replace(/\s+$/u, '')).join('\n')}\n` : '';
  const metas = all(root, (e) => e.name === 'meta' && /^(robots)$/i.test(String(e.attrs.name ?? '')));
  const tokens = metas.flatMap((m) => String(m.attrs.content ?? '').toLowerCase().split(/[\s,]+/));
  const noindex = tokens.includes('noindex') || tokens.includes('none');
  const nofollow = tokens.includes('nofollow') || tokens.includes('none');
  const scripts = all(root, (e) => e.name === 'script').length;
  const appRoot = find(root, (e) => APP_ROOT_IDS.has(String(e.attrs.id ?? '')) || e.attrs['data-reactroot'] !== undefined || e.attrs['ng-version'] !== undefined);
  const rootChars = appRoot ? textContent(appRoot).replace(/\s+/g, '').length : null;
  const chars = markdown.replace(/\s+/g, '').length;
  const jsRendered = scripts > 0 && chars < 200 && (bytes.length >= 4096 || (rootChars !== null && rootChars < 40));
  const tooDeep = all(root, (e) => e.tooDeep === true).length > 0;
  return { markdown, links: collectLinks(root, effective), noindex, nofollow, jsRendered, charset, tooDeep };
}

export function htmlToMarkdown(input, opts) {
  return convertHtml(input, opts).markdown;
}
