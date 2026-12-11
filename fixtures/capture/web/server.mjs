// server.mjs — a local test website for website capture (SPEC 30.1). Listens on 127.0.0.1 on an ephemeral port only;
// no test ever reaches the internet. It serves fixtures/capture/web/site/ under fixed routes, records every request
// (path, user agent, time), and lets a test replace any route (`set(path, { status, type, body, headers })`, a
// `(req, res) => ...` handler for slow or broken answers, or `set(path, null)` for a 404).
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = join(dirname(fileURLToPath(import.meta.url)), 'site');
const HTML = 'text/html; charset=utf-8';
// The site's robots.txt: a group for another agent that must not apply, and the `*` group with a Crawl-delay.
export const ROBOTS = ['# Rules for the example workshop', 'User-agent: SomeOtherBot', 'Disallow: /', '', 'User-agent: *',
  'Disallow: /staff/', 'Allow: /staff/open', 'Crawl-delay: 0.2', ''].join('\n');
const file = (name, type = HTML) => ({ status: 200, type, body: readFileSync(join(SITE, name)) });

export function defaultRoutes() {
  return {
    '/': file('index.html'),
    '/hours': file('hours.html'),
    '/events/': file('events/index.html'),
    '/news': file('news.html'),
    '/app': file('app.html'),
    '/staff/open': file('staff/open.html'),
    '/staff/notes': file('staff/notes.html'),
    '/robots.txt': { status: 200, type: 'text/plain', body: ROBOTS },
    '/old-page': { status: 301, headers: { location: '/news' } },
    '/away': { status: 302, headers: { location: 'https://partner.example.net/' } },
    '/feed': { status: 200, type: 'application/json', body: '{"items":[]}' },
  };
}

export async function startSite(overrides = {}) {
  const routes = { ...defaultRoutes(), ...overrides };
  const log = [];
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname + (new URL(req.url, 'http://x').search);
    log.push({ path, ua: req.headers['user-agent'], t: performance.now() });
    const r = routes[path] ?? routes[new URL(req.url, 'http://x').pathname];
    if (!r) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return; }
    if (typeof r === 'function') { r(req, res); return; }
    res.writeHead(r.status, { ...(r.type ? { 'content-type': r.type } : {}), ...(r.headers ?? {}) });
    res.end(r.body ?? '');
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url,
    log,
    set(path, route) { if (route === null) delete routes[path]; else routes[path] = route; },
    close: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }),
  };
}
