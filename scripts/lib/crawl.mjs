// crawl.mjs — fetching for website capture (SPEC 7.1, 30.1; D-076, D-084). The only engine module that touches the
// network; only `cm capture` imports it, never a gate.
//
// crawl({ start, mode, maxPages, delayMs, allowHttp, maxBytes, timeoutMs, maxDelayMs, budgetMs }) ->
//   { ok: true, start, scope, robots: { url, status, group, crawlDelay }, delayMs, delayCapped, pages, skipped,
//     truncated, stopped, partial } | { ok: false, reason }
//   mode 'site': start page, then same-origin links under its folder, breadth-first; 'page': the one page.
//   robots.txt first (a group naming AGENT_TOKENS, else `*`; 4xx other than 429 allows all; 429, 5xx, a network
//   failure or a file over ROBOTS_MAX_BYTES is ok: false); one request at a time, delayMs apart or the Crawl-delay if
//   longer, never more than maxDelayMs (60 s; delayCapped says it was clamped); the crawl stops, truncated, when the
//   next request would pass budgetMs (30 min). http refused without allowHttp; redirects by hand, at most 5, within
//   the origin and, for a site, under the start folder; maxBytes and timeoutMs per page, body included; HTML types
//   only; a header charset other than UTF-8 on a page that declares none is skipped; query-string and binary-type
//   links are recorded, not fetched; an empty query is dropped; a page with the same HTML as one already captured is
//   recorded, not kept; a page whose meta robots or X-Robots-Tag says nofollow (or none) is not followed.
//   pages: [{ url, requested?, status, bytes, converted: convertHtml(bytes, { base: url }), noindex }];
//   skipped: [{ url, reason, transient? }]: transient (a timeout, a broken connection, 429 or 5xx) means the page may
//   be there next time; `partial` says some page was skipped that way (capture exits 1 and marks nothing missing).
import { convertHtml, sniffCharset } from './html.mjs';
import { parseRobots, robotsFor } from './robots.mjs';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
export const AGENT_NAME = 'ConversationMachine';
// The product token robots.txt is read for; the 1.6.0 User-Agent's first word is accepted as well.
export const AGENT_TOKENS = [AGENT_NAME, `${AGENT_NAME}-capture`];
export const USER_AGENT = `${AGENT_NAME}/${VERSION} (website capture: a one-off snapshot of public pages for a chatbot's facts; obeys robots.txt)`;
export const DEFAULTS = Object.freeze({ maxPages: 50, delayMs: 1000, maxBytes: 2 * 1024 * 1024, timeoutMs: 20000, maxDelayMs: 60000, budgetMs: 30 * 60000 });
export const ROBOTS_MAX_BYTES = 512 * 1024;
const BINARY = /\.(pdf|jpe?g|png|gif|webp|avif|svg|ico|bmp|tiff?|mp[34]|m4a|wav|ogg|webm|mov|avi|zip|gz|tgz|rar|7z|docx?|xlsx?|pptx?|odt|ods|csv|json|xml|rss|atom|txt|js|css|woff2?|ttf|otf|eot|exe|dmg|apk)$/i;
const HTML_TYPES = new Set(['text/html', 'application/xhtml+xml']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failed = (e) => e.cause?.code ?? (e.name === 'TypeError' ? e.message : e.name);

export async function crawl(opts) {
  const { start, mode = 'site', maxPages = DEFAULTS.maxPages, delayMs = DEFAULTS.delayMs, allowHttp = false,
    maxBytes = DEFAULTS.maxBytes, timeoutMs = DEFAULTS.timeoutMs, maxDelayMs = DEFAULTS.maxDelayMs, budgetMs = DEFAULTS.budgetMs } = opts;
  let startUrl;
  try { startUrl = new URL(start); } catch { return { ok: false, reason: `"${start}" is not a URL` }; }
  if (startUrl.protocol === 'http:' && !allowHttp) return { ok: false, reason: `${start} is http, not https; pass --allow-http to capture it anyway` };
  if (startUrl.protocol !== 'https:' && startUrl.protocol !== 'http:') return { ok: false, reason: `${start}: only https (or http with --allow-http) is captured` };
  if (startUrl.username || startUrl.password) return { ok: false, reason: `${start} carries credentials; capture public pages only` };
  startUrl.hash = '';
  if (startUrl.search === '') startUrl.search = '';
  const origin = startUrl.origin;
  const scope = startUrl.pathname.slice(0, startUrl.pathname.lastIndexOf('/') + 1);
  const began = Date.now();

  let requests = 0;
  let wait = Math.min(delayMs, maxDelayMs);
  async function request(url) {
    if (requests++ > 0 && wait > 0) await sleep(wait);
    return fetch(url, { redirect: 'manual', headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1' }, signal: AbortSignal.timeout(timeoutMs) });
  }
  // The body within `cap` bytes, or null when over. A timeout or a broken connection throws.
  async function body(res, cap = maxBytes) {
    const declared = Number(res.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > cap) { await res.body?.cancel(); return null; }
    const chunks = [];
    let n = 0;
    for await (const chunk of res.body ?? []) {
      n += chunk.length;
      if (n > cap) { await res.body.cancel().catch(() => {}); return null; }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks.map((c) => Buffer.from(c)));
  }

  // robots.txt (RFC 9309: redirects followed, 4xx means no rules, anything else unreadable; 429 and an oversized file
  // are unreadable too: the capture never reads a file it could not read whole as "no rules").
  const robotsUrl = `${origin}/robots.txt`;
  let robotsStatus;
  let groups = [];
  try {
    let url = robotsUrl;
    let res;
    for (let hop = 0; ; hop++) {
      res = await request(url);
      if (res.status >= 300 && res.status < 400 && res.headers.get('location') && hop < 5) {
        await res.body?.cancel();
        const next = new URL(res.headers.get('location'), url);
        if (next.protocol === 'http:' && !allowHttp) return { ok: false, reason: `${robotsUrl} redirects to http; nothing was fetched` };
        url = next.href;
        continue;
      }
      break;
    }
    robotsStatus = res.status;
    if (res.status >= 200 && res.status < 300) {
      const bytes = await body(res, ROBOTS_MAX_BYTES);
      if (bytes === null) return { ok: false, reason: `${robotsUrl} is over ${ROBOTS_MAX_BYTES} bytes; a robots.txt that cannot be read whole is not read as "no rules"` };
      groups = parseRobots(bytes.toString('utf8'));
    } else if (res.status >= 400 && res.status < 500 && res.status !== 429) await res.body?.cancel();
    else { await res.body?.cancel(); return { ok: false, reason: `${robotsUrl} answered ${res.status}; a site whose robots.txt cannot be read is not crawled` }; }
  } catch (e) {
    return { ok: false, reason: `${robotsUrl} could not be read (${failed(e)}); nothing was fetched` };
  }
  const robots = robotsFor(groups, AGENT_TOKENS);
  const asked = robots.crawlDelay === null ? 0 : robots.crawlDelay * 1000;
  const delayCapped = asked > maxDelayMs;
  wait = Math.min(Math.max(delayMs, Math.round(Math.min(asked, maxDelayMs))), maxDelayMs);
  const allowed = (u) => robots.allowed(`${u.pathname}${u.search}`);

  const pages = [];
  const skipped = [];
  const why = new Map();
  const seen = new Set([startUrl.href]);
  const byHash = new Map();
  const queue = [startUrl.href];
  const skip = (url, reason, transient = false) => { skipped.push({ url, reason, ...(transient ? { transient: true } : {}) }); why.set(url, reason); return null; };

  async function fetchPage(requested) {
    let url = requested;
    for (let hop = 0; hop <= 5; hop++) {
      const u = new URL(url);
      if (!allowed(u)) return skip(url, 'robots.txt disallows it');
      let res;
      try { res = await request(url); } catch (e) { return skip(url, `request failed (${failed(e)})`, true); }
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        await res.body?.cancel();
        let next;
        try { next = new URL(res.headers.get('location'), url); } catch { return skip(url, 'redirect to an unreadable location'); }
        next.hash = '';
        if (next.search === '') next.search = '';
        if (next.origin !== origin) return skip(url, `redirect leaves the site (${next.origin})`);
        if (mode === 'site' && !next.pathname.startsWith(scope)) return skip(url, `redirect leaves the start folder (${next.pathname})`);
        if (hop === 5) return skip(url, 'more than 5 redirects');
        if (next.href !== requested && seen.has(next.href)) {
          return skip(url, why.has(next.href) ? `redirect to ${next.href}, which was skipped (${why.get(next.href)})` : `redirect to ${next.href}, which is captured on its own`);
        }
        seen.add(next.href);
        url = next.href;
        continue;
      }
      if (res.status < 200 || res.status >= 300) { await res.body?.cancel(); return skip(url, `HTTP ${res.status}`, res.status === 429 || res.status >= 500); }
      const type = String(res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (!HTML_TYPES.has(type)) { await res.body?.cancel(); return skip(url, `not HTML (${type || 'no content type'})`); }
      const headerCharset = /charset\s*=\s*"?([^";\s]+)/i.exec(String(res.headers.get('content-type') ?? ''))?.[1];
      let bytes;
      try { bytes = await body(res); } catch (e) { return skip(url, `request failed while reading the page (${failed(e)})`, true); }
      if (bytes === null) return skip(url, `over ${maxBytes} bytes`);
      const sniffed = sniffCharset(bytes);
      if (headerCharset) {
        let label;
        try { label = new TextDecoder(headerCharset).encoding; } catch { label = headerCharset.toLowerCase(); }
        if (!sniffed.declared && label !== 'utf-8') return skip(url, `the HTTP header says charset ${headerCharset} and the page declares none`);
        if (sniffed.declared && label !== sniffed.charset) return skip(url, `the HTTP header says charset ${headerCharset} and the page says ${sniffed.charset}`);
      }
      const digest = createHash('sha256').update(bytes).digest('hex');
      if (byHash.has(digest)) return skip(url, `same HTML as ${byHash.get(digest)}`);
      byHash.set(digest, url);
      const converted = convertHtml(bytes, { base: url });
      const xRobots = String(res.headers.get('x-robots-tag') ?? '').toLowerCase().split(/[\s,:]+/);
      const page = { url, status: res.status, bytes, converted, noindex: converted.noindex || xRobots.includes('noindex') || xRobots.includes('none'),
        nofollow: converted.nofollow || xRobots.includes('nofollow') || xRobots.includes('none') };
      if (url !== requested) page.requested = requested;
      return page;
    }
    return skip(requested, 'more than 5 redirects');
  }

  let stopped = null;
  while (queue.length && pages.length < maxPages) {
    if (requests > 0 && Date.now() - began + wait > budgetMs) { stopped = `the time budget of ${Math.round(budgetMs / 1000)} s`; break; }
    const url = queue.shift();
    const page = await fetchPage(url);
    if (!page) continue;
    pages.push(page);
    if (mode !== 'site' || page.nofollow) continue;
    for (const link of page.converted.links) {
      const u = new URL(link);
      if (u.search === '') u.search = '';
      if (u.origin !== origin || !u.pathname.startsWith(scope) || seen.has(u.href)) continue;
      seen.add(u.href);
      if (u.search) { skip(u.href, 'query string (not followed)'); continue; }
      if (BINARY.test(u.pathname)) { skip(u.href, `not HTML (by extension ${/\.[^.]+$/.exec(u.pathname)[0].toLowerCase()})`); continue; }
      queue.push(u.href);
    }
  }
  if (!pages.length || (pages[0].requested ?? pages[0].url) !== startUrl.href) {
    const reason = why.get(startUrl.href) ?? (stopped ? stopped : 'not captured');
    return { ok: false, reason: `the start page ${startUrl.href} was not captured: ${reason}` };
  }
  if (queue.length && !stopped && pages.length >= maxPages) stopped = `--pages ${maxPages}`;
  return { ok: true, start: startUrl.href, scope: `${origin}${scope}`, robots: { url: robotsUrl, status: robotsStatus, group: robots.group, crawlDelay: robots.crawlDelay },
    delayMs: wait, delayCapped, pages, skipped, truncated: queue.length > 0, stopped, partial: skipped.some((s) => s.transient) };
}
