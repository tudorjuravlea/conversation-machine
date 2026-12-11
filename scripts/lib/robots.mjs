// robots.mjs — robots.txt rules for website capture (RFC 9309; SPEC 30.1; D-076, D-084). Pure.
//
// parseRobots(text) -> [{ agents: string[] (lower case product tokens), rules: [{ allow, pattern }], crawlDelay: number | null }]
//   Groups start at a `User-agent` line that follows a rule line; consecutive `User-agent` lines share one group, and
//   lines that are not rules (Sitemap, unknown fields) do not end that run. An agent value is read as its product
//   token: lower case, up to the first `/` or space ("ConversationMachine/1.0" is "conversationmachine"). `#` starts a
//   comment. An empty `Disallow` allows everything and is dropped. `Crawl-delay` is seconds (decimals allowed).
// robotsFor(groups, tokens) -> { allowed(pathAndQuery) -> boolean, crawlDelay, group: 'token' | '*' | 'none' }
//   The groups naming any of `tokens` (a string or a list, case-insensitive) apply, merged; else the `*` groups,
//   merged; else none. Patterns and paths are compared in one percent-encoded form (RFC 9309 2.2.2): characters
//   outside printable ASCII and unsafe ones are percent-encoded as UTF-8, escapes of unreserved characters are
//   decoded, hex is upper case. A path is matched against each pattern from its start; `*` matches any run of
//   characters and a final `$` anchors the end. The longest matching pattern wins; on a tie Allow wins; no match
//   allows. /robots.txt is always allowed.

const RULE_KEYS = new Set(['allow', 'disallow', 'crawl-delay']);

export function parseRobots(text) {
  const groups = [];
  let cur = null;
  let lastWasAgent = false;
  for (const raw of String(text).replace(/^﻿/, '').split(/\r\n|\r|\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [], crawlDelay: null }; groups.push(cur); }
      cur.agents.push(value.toLowerCase().split(/[\s/]/)[0]);
      lastWasAgent = true;
      continue;
    }
    if (!RULE_KEYS.has(key)) continue;
    lastWasAgent = false;
    if (!cur) continue;
    if (key === 'allow' || key === 'disallow') {
      if (value) cur.rules.push({ allow: key === 'allow', pattern: normalisePath(value) });
    } else {
      const n = Number(value);
      if (Number.isFinite(n) && n >= 0) cur.crawlDelay = n;
    }
  }
  return groups;
}

const UNRESERVED = /[A-Za-z0-9\-._~]/;
/** One comparable form for a robots pattern or a URL path: UTF-8 percent-encoding of what is not plain URL text,
 * escapes of unreserved characters decoded, upper-case hex. `*` and `$` are kept for patterns. */
export function normalisePath(p) {
  const esc = (ch) => { try { return encodeURIComponent(ch); } catch { return '%EF%BF%BD'; } };
  const enc = [...String(p)].map((ch) => (/[!-~]/.test(ch) && !/["<>\\^`{|}]/.test(ch) ? ch : esc(ch))).join('');
  return enc.replace(/%([0-9A-Fa-f]{2})/g, (m, hex) => {
    const c = String.fromCharCode(parseInt(hex, 16));
    return UNRESERVED.test(c) ? c : `%${hex.toUpperCase()}`;
  });
}

function matches(pattern, path) {
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const re = new RegExp(`^${body.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}${anchored ? '$' : ''}`);
  return re.test(path);
}

export function robotsFor(groups, tokens) {
  const want = (Array.isArray(tokens) ? tokens : [tokens]).map((t) => String(t).toLowerCase());
  let chosen = groups.filter((g) => g.agents.some((a) => want.includes(a)));
  let group = 'token';
  if (!chosen.length) { chosen = groups.filter((g) => g.agents.includes('*')); group = chosen.length ? '*' : 'none'; }
  const rules = chosen.flatMap((g) => g.rules);
  const delays = chosen.map((g) => g.crawlDelay).filter((d) => d !== null);
  return {
    group,
    crawlDelay: delays.length ? Math.max(...delays) : null,
    allowed(pathAndQuery) {
      if (pathAndQuery === '/robots.txt') return true;
      const path = normalisePath(pathAndQuery);
      let best = null;
      for (const r of rules) {
        if (!matches(r.pattern, path)) continue;
        if (!best || r.pattern.length > best.pattern.length || (r.pattern.length === best.pattern.length && r.allow && !best.allow)) best = r;
      }
      return best ? best.allow : true;
    },
  };
}
