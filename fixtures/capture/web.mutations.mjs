// web.mutations.mjs — planted one-line breaks of website capture (CM-META-003; SPEC 30.1). Each must make the web
// suites (fixtures/capture/web.test.mjs and webcap.test.mjs, the WEBCAP-EVAL reproductions) fail: the converter's
// entities, hidden content, tokenizer and depth cap; robots.txt precedence, encoding, tokens and grouping; the crawler's
// robots check, delay, budget, caps, redirects, transient skips, nofollow and duplicates; capture's names, staging,
// partial exit and suspect handling; re-capture's year wrap, HTML-only, moved, bare and sibling cases.
// `cm mutate --suite fixtures/capture/web.mutations.mjs` runs them.
export const GATE = 'capture';
export const TESTS = ['fixtures/capture/web.test.mjs', 'fixtures/capture/webcap.test.mjs'];
const HTML = 'scripts/lib/html.mjs';
const ROBOTS = 'scripts/lib/robots.mjs';
const CRAWL = 'scripts/lib/crawl.mjs';
const CAPTURE = 'scripts/capture.mjs';
const RECAP = 'scripts/lib/recapture.mjs';
export const MUTATIONS = [
  { id: 'html-entities-off', file: HTML, from: 'if (semi && ENTITIES.has(name)) return String.fromCodePoint(ENTITIES.get(name));', to: 'if (false) return String.fromCodePoint(ENTITIES.get(name));' },
  { id: 'html-hidden-kept', file: HTML, from: 'if (DROP.has(el.name) || el.hide) return true;', to: 'if (DROP.has(el.name)) return true;' },
  { id: 'html-cdata-text', file: HTML, from: '    // `<![CDATA[` outside SVG and MathML (both dropped) is a bogus comment up to the first `>`, as in browsers.\n',
    to: "    if (s.startsWith('<![CDATA[', i)) { const e = s.indexOf(']]>', i + 9); text(s.slice(i + 9, e < 0 ? s.length : e)); i = e < 0 ? s.length : e + 3; continue; }\n" },
  { id: 'html-script-escape-off', file: HTML, from: "if (name === 'script') end = scriptEnd(s, j);", to: "if (false) end = scriptEnd(s, j);" },
  { id: 'html-style-hide-off', file: HTML, from: "  || hides(String(el.attrs.style ?? ''))\n", to: '' },
  { id: 'html-reveal-hidden', file: HTML, from: "(zero(d.opacity) && !animated)", to: "zero(d.opacity)" },
  { id: 'html-class-hide-off', file: HTML, from: "  || String(el.attrs.class ?? '').split(/\\s+/).some((c) => classes.has(c));", to: ';' },
  { id: 'html-stylesheet-off', file: HTML, from: "for (const el of els) if (el.name === 'style') hiddenClassesOf(", to: "for (const el of []) if (el.name === 'style') hiddenClassesOf(" },
  { id: 'html-depth-cap-off', file: HTML, from: 'if (stack.length > MAX_DEPTH) { top().tooDeep = true; return; }', to: '' },
  { id: 'robots-first-match', file: ROBOTS, from: 'if (!best || r.pattern.length > best.pattern.length || (r.pattern.length === best.pattern.length && r.allow && !best.allow)) best = r;', to: 'if (!best) best = r;' },
  { id: 'robots-tie-disallow', file: ROBOTS, from: '(r.pattern.length === best.pattern.length && r.allow && !best.allow)', to: 'false' },
  { id: 'robots-path-raw', file: ROBOTS, from: 'const path = normalisePath(pathAndQuery);', to: 'const path = pathAndQuery;' },
  { id: 'robots-pattern-raw', file: ROBOTS, from: 'pattern: normalisePath(value)', to: 'pattern: value' },
  { id: 'robots-token-exact', file: ROBOTS, from: "cur.agents.push(value.toLowerCase().split(/[\\s/]/)[0]);", to: 'cur.agents.push(value.toLowerCase());' },
  { id: 'robots-unknown-ends-group', file: ROBOTS, from: 'if (!RULE_KEYS.has(key)) continue;', to: 'if (!RULE_KEYS.has(key)) { lastWasAgent = false; continue; }' },
  { id: 'crawl-robots-ignored', file: CRAWL, from: "if (!allowed(u)) return skip(url, 'robots.txt disallows it');", to: "if (false) return skip(url, 'robots.txt disallows it');" },
  { id: 'crawl-delay-ignored', file: CRAWL, from: 'const asked = robots.crawlDelay === null ? 0 : robots.crawlDelay * 1000;', to: 'const asked = 0;' },
  { id: 'crawl-delay-uncapped', file: CRAWL, from: 'wait = Math.min(Math.max(delayMs, Math.round(Math.min(asked, maxDelayMs))), maxDelayMs);', to: 'wait = Math.max(delayMs, Math.round(asked));' },
  { id: 'crawl-budget-off', file: CRAWL, from: 'if (requests > 0 && Date.now() - began + wait > budgetMs)', to: 'if (false)' },
  { id: 'crawl-body-unguarded', file: CRAWL, from: 'try { bytes = await body(res); } catch (e) {', to: 'bytes = await body(res); if (false) { const e = {};' },
  { id: 'crawl-robots-cap-open', file: CRAWL, from: 'if (bytes === null) return { ok: false, reason: `${robotsUrl} is over', to: 'if (false) return { ok: false, reason: `${robotsUrl} is over' },
  { id: 'crawl-429-allows', file: CRAWL, from: 'res.status < 500 && res.status !== 429)', to: 'res.status < 500)' },
  { id: 'crawl-redirect-scope-off', file: CRAWL, from: "if (mode === 'site' && !next.pathname.startsWith(scope))", to: 'if (false)' },
  { id: 'crawl-transient-off', file: CRAWL, from: 'return skip(url, `HTTP ${res.status}`, res.status === 429 || res.status >= 500);', to: 'return skip(url, `HTTP ${res.status}`);' },
  { id: 'crawl-nofollow-off', file: CRAWL, from: "if (mode !== 'site' || page.nofollow) continue;", to: "if (mode !== 'site') continue;" },
  { id: 'crawl-duplicate-off', file: CRAWL, from: 'if (byHash.has(digest)) return skip(', to: 'if (false) return skip(' },
  { id: 'names-unhashed', file: 'scripts/lib/websnap.mjs', from: 'const h = sha256(u.href).slice(0, 10);', to: 'const h = sha256(u.hostname).slice(0, 10);' },
  { id: 'capture-place-check-off', file: CAPTURE, from: 'if (k === parts.length && isDir) red(', to: 'if (false) red(' },
  { id: 'capture-partial-exit-off', file: CAPTURE, from: 'process.exit(partial ? 1 : 0);', to: 'process.exit(0);' },
  { id: 'capture-missing-on-partial', file: CAPTURE, from: "site: w.mode === 'site' && !r.truncated && !r.partial", to: "site: w.mode === 'site' && !r.truncated" },
  { id: 'capture-suspect-title', file: CAPTURE, from: '&& !c.suspect)?.text;', to: ')?.text;' },
  { id: 'suspect-fold-off', file: 'scripts/lib/suspect.mjs', from: '.map((ch) => LOOK_ALIKE.get(ch) ?? ch)', to: '.map((ch) => ch)' },
  { id: 'recap-yearwrap-off', file: RECAP, from: 'if (!full.length && last < first) {', to: 'if (false) {' },
  { id: 'recap-html-only-off', file: RECAP, from: 'if (s.html && row.html && row.html.sha256 !== s.html.sha256) htmlOnly.push(ref); else unchanged++;', to: 'unchanged++;' },
  { id: 'recap-moved-off', file: RECAP, from: 'const moved = Boolean(old && now && old.text === now.text && old.paragraph !== now.paragraph);', to: 'const moved = false;' },
  { id: 'recap-sibling-off', file: RECAP, from: '&& jaccard(letters(old.text), letters(at.text)) < 0.8) now = null;', to: '&& false) now = null;' },
  { id: 'recap-bare-off', file: RECAP, from: 'entries.push({ pointer: `/${section}/${i}`, entry: e[idKey], source_id: sid, span: null,', to: 'if (false) entries.push({ pointer: `/${section}/${i}`, entry: e[idKey], source_id: sid, span: null,' },
];
