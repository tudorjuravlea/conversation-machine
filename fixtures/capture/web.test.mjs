// web.test.mjs — website and URL capture (SPEC 7.1, 7.2, 30.1; D-075 to D-081). Offline: every page comes from a
// node:http server on 127.0.0.1 (web/server.mjs). Converter goldens and determinism; robots precedence; a whole-site
// crawl (robots, Crawl-delay, redirect, skips, User-Agent, both snapshots, flags, suspect text); identical re-capture,
// --pages, missing_since; refusals that write nothing; a cited web page frozen and linted clean, then re-captured after
// a figure changed; switch proposals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { sha256 } from '../../scripts/lib/canonical.mjs';
import { convertHtml, htmlToMarkdown, decodeEntities } from '../../scripts/lib/html.mjs';
import { parseRobots, robotsFor } from '../../scripts/lib/robots.mjs';
import { USER_AGENT } from '../../scripts/lib/crawl.mjs';
import { switchProposals } from '../../scripts/lib/recapture.mjs';
import { extractFigures } from '../../scripts/lib/figures.mjs';
import { loadProfile } from '../../scripts/lib/text.mjs';
import { tempDir, botTreeCopy } from '../lib/tmp.mjs';
import { startSite } from './web/server.mjs';
import { GOLDEN_BASE } from './web/regen-golden.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CM = join(ROOT, 'bin', 'cm.mjs');
const GOLDEN = join(ROOT, 'fixtures', 'capture', 'html');
const MINIMAL = join(ROOT, 'fixtures', 'lock', 'minimal');
const json = (dir, rel) => parseStrict(readFileSync(join(dir, rel)));
// The server runs in this process, so the CLI must run asynchronously (a sync spawn would block the server).
const cm = (...args) => new Promise((ok) => {
  const c = spawn(process.execPath, [CM, ...args], { cwd: ROOT });
  let stdout = '';
  let stderr = '';
  c.stdout.on('data', (d) => { stdout += d; });
  c.stderr.on('data', (d) => { stderr += d; });
  c.on('close', (status) => ok({ status, stdout, stderr }));
});
async function newBot(id = 'web-demo') {
  const dir = join(tempDir('cm-web-'), id);
  const r = await cm('new-bot', id, '--dir', dir);
  assert.equal(r.status, 0, r.stderr);
  return dir;
}
const NO_DELAY_ROBOTS = { status: 200, type: 'text/plain', body: 'User-agent: *\nDisallow: /staff/\nAllow: /staff/open\n' };

// ------------------------------------------------------------------------------------------------
// Converter

test('converter goldens: every fixtures/capture/html/*.html converts to its .md, twice the same', () => {
  const names = readdirSync(GOLDEN).filter((n) => n.endsWith('.html')).sort();
  assert.ok(names.length >= 8, names.join(' '));
  for (const n of names) {
    const bytes = readFileSync(join(GOLDEN, n));
    const want = readFileSync(join(GOLDEN, n.replace(/\.html$/, '.md')), 'utf8');
    const a = htmlToMarkdown(bytes, { base: GOLDEN_BASE });
    assert.equal(a, want, n);
    assert.equal(htmlToMarkdown(Buffer.from(bytes), { base: GOLDEN_BASE }), a, `${n} is not deterministic`);
  }
});

test('converter: entities, whitespace, control and format characters, NFC, markers, chrome and hidden content', () => {
  assert.equal(decodeEntities('&amp;&lt;&gt;&quot;&#39;&euro;&#x20AC;&#128;&#150;&nbsp;&bogus;&amp'), '&<>"\'€€€– &bogus;&', 'a legacy reference without ; is read, as browsers do');
  const md = htmlToMarkdown('<p>a&#8203;b­c‎d\u0007e</p><p>e&#769;</p><p>- x</p><script>no</script><nav>no</nav><p hidden>no</p>');
  assert.equal(md, 'abcde\n\né\n\n\\- x\n');
  assert.equal(md.normalize('NFC'), md);
  assert.equal(htmlToMarkdown(''), '');
  assert.equal(htmlToMarkdown('<p>x</p>', { base: 'https://a.example.org/' }), 'x\n');
  const latin = readFileSync(join(GOLDEN, 'latin1.html'));
  assert.equal(convertHtml(latin).charset, 'windows-1252');
  assert.match(htmlToMarkdown(latin), /Café at 5 € and naïve\./);
});

test('converter: links resolve against the page and <base>, the frontier keeps http(s) only, noindex and JS pages are seen', () => {
  const r = convertHtml('<a href="a">A</a><a href="/b#x">B</a><a href="mailto:x@example.org">m</a><a rel="nofollow" href="/c">c</a><a href="https://o.example.net/">o</a>', { base: 'https://s.example.org/d/p' });
  assert.equal(r.markdown, '[A](https://s.example.org/d/a)[B](https://s.example.org/b)[m](mailto:x@example.org)[c](https://s.example.org/c)[o](https://o.example.net/)\n');
  assert.deepEqual(r.links, ['https://s.example.org/d/a', 'https://s.example.org/b', 'https://o.example.net/']);
  assert.equal(convertHtml('<meta name="robots" content="NOINDEX,follow"><p>x</p>').noindex, true);
  assert.equal(convertHtml('<meta name="robots" content="index"><p>x</p>').noindex, false);
  assert.equal(convertHtml('<div id="root"></div><script>x()</script>').jsRendered, true);
  assert.equal(convertHtml('<p>Short page.</p><script>x()</script>').jsRendered, false, 'a small page with a script and no app root is not flagged');
  assert.equal(convertHtml(`<div id="root"></div><script>x()</script><p>${'Real text. '.repeat(30)}</p>`).jsRendered, false);
});

// ------------------------------------------------------------------------------------------------
// robots.txt

test('robots.txt: the agent group wins over *, longest match, Allow on a tie, wildcards, Crawl-delay', () => {
  const groups = parseRobots([
    '# comment', 'User-agent: *', 'Disallow: /staff/', 'Allow: /staff/open', 'Crawl-delay: 2', '',
    'User-agent: OtherBot', 'User-agent: ConversationMachine', 'Disallow: /drafts', 'Allow: /drafts/public$', 'Disallow: /*.json$',
    'Disallow: /tie', 'Allow: /tie', 'Disallow:', 'Crawl-delay: 0.5',
  ].join('\r\n'));
  assert.equal(groups.length, 2);
  const mine = robotsFor(groups, 'ConversationMachine');
  assert.equal(mine.group, 'token');
  assert.equal(mine.crawlDelay, 0.5);
  assert.equal(mine.allowed('/staff/x'), true, 'the * group does not apply once a group names the agent');
  assert.equal(mine.allowed('/drafts/a'), false);
  assert.equal(mine.allowed('/drafts/public'), true);
  assert.equal(mine.allowed('/drafts/public/more'), false, '$ anchors the end');
  assert.equal(mine.allowed('/data/x.json'), false);
  assert.equal(mine.allowed('/data/x.json?y'), true);
  assert.equal(mine.allowed('/tie'), true, 'Allow wins a tie');
  assert.equal(mine.allowed('/robots.txt'), true);
  const any = robotsFor(groups, 'SomethingElse');
  assert.equal(any.group, '*');
  assert.equal(any.crawlDelay, 2);
  assert.equal(any.allowed('/staff/x'), false);
  assert.equal(any.allowed('/staff/open'), true, 'the longer Allow wins');
  assert.equal(robotsFor([], 'x').allowed('/anything'), true);
  assert.equal(robotsFor(parseRobots('User-agent: *\nDisallow: /'), 'x').allowed('/'), false);
});

// ------------------------------------------------------------------------------------------------
// Crawl

test('a whole-site crawl: robots, Crawl-delay, redirect, skips, User-Agent, both snapshots with hashes, flags', async () => {
  const site = await startSite();
  try {
    const dir = await newBot();
    const before = readFileSync(join(dir, 'conversation-lock.json'));
    const r = await cm('capture', '--bot', dir, '--from', `website:${site.url}/`, '--allow-http', '--delay', '0');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(readFileSync(join(dir, 'conversation-lock.json')), before, 'capture wrote the lock');
    const paths = site.log.map((l) => l.path);
    assert.equal(paths[0], '/robots.txt', 'robots.txt is read first');
    for (const never of ['/staff/notes', '/files/price-list.pdf', '/search?q=drill']) assert.ok(!paths.includes(never), `${never} was fetched`);
    assert.ok(!paths.includes('/'.concat('x')), 'only linked pages are requested');
    assert.ok(site.log.every((l) => l.ua === USER_AGENT), 'every request names the tool');
    assert.doesNotMatch(USER_AGENT, /@|\/Users\/|home/i);
    for (let i = 1; i < site.log.length; i++) assert.ok(site.log[i].t - site.log[i - 1].t >= 180, `requests ${i - 1} and ${i} came ${site.log[i].t - site.log[i - 1].t} ms apart; Crawl-delay is 0.2 s`);
    const rows = json(dir, 'sources/SOURCES.json').sources;
    const host = new URL(site.url).port;
    const byPath = new Map(rows.map((s) => [new URL(s.origin).pathname, s]));
    assert.deepEqual([...byPath.keys()].sort(), ['/', '/app', '/events/', '/hours', '/news', '/staff/open']);
    for (const s of rows) {
      assert.equal(s.kind, 'website');
      assert.match(s.locator, new RegExp(`^website/127\\.0\\.0\\.1_${host}/.+\\.md$`));
      assert.match(s.html.locator, /\.html$/);
      const md = readFileSync(join(dir, 'sources', s.locator));
      const html = readFileSync(join(dir, 'sources', s.html.locator));
      assert.equal(s.sha256, sha256(md));
      assert.equal(s.html.sha256, sha256(html));
      assert.equal(s.html.bytes, html.length);
      assert.equal(md.toString('utf8'), htmlToMarkdown(html, { base: s.origin }), `${s.id}: converting the stored HTML again gives other text`);
      assert.equal(htmlToMarkdown(html, { base: s.origin }), htmlToMarkdown(html, { base: s.origin }));
    }
    assert.equal(byPath.get('/news').origin, `${site.url}/news`, 'the redirect target is the origin');
    assert.equal(byPath.get('/news').noindex, true);
    assert.equal(byPath.get('/app').js_rendered, true);
    assert.ok(!byPath.get('/hours').js_rendered && !byPath.get('/hours').noindex);
    assert.match(readFileSync(join(dir, 'sources', byPath.get('/hours').locator), 'utf8'), /^\| Tuesday \| 10:00 \| 18:00 \|$/m);
    assert.match(readFileSync(join(dir, 'sources', byPath.get('/events/').locator), 'utf8'), /^1\. Repair evenings\n {2}- First Tuesday of the month$/m);
    assert.doesNotMatch(readFileSync(join(dir, 'sources', byPath.get('/').locator), 'utf8'), /Footer text|window\.analytics/);
    const crawl = json(dir, 'capture/crawl.json').crawls[0];
    assert.equal(crawl.robots.crawlDelay, 0.2);
    assert.equal(crawl.delay_ms, 200);
    assert.equal(crawl.truncated, false);
    const reasons = Object.fromEntries(crawl.skipped.map((s) => [new URL(s.url).pathname + new URL(s.url).search, s.reason]));
    assert.match(reasons['/staff/notes'], /robots/);
    assert.match(reasons['/files/price-list.pdf'], /not HTML/);
    assert.match(reasons['/feed'], /not HTML \(application\/json\)/);
    assert.match(reasons['/search?q=drill'], /query/);
    assert.match(reasons['/away'], /leaves the site/);
    assert.match(reasons['/missing'], /HTTP 404/);
    assert.ok(!crawl.skipped.some((s) => s.url.includes('partner.example.net/visit')), 'off-site links are not crawled');
    assert.equal(crawl.pages.find((p) => p.url.endsWith('/news')).requested, `${site.url}/old-page`);
    const gaps = json(dir, 'capture/gaps.json');
    assert.deepEqual(gaps.js_rendered, [byPath.get('/app').id]);
    const { candidates } = json(dir, 'capture/candidates.json');
    const suspect = candidates.filter((c) => c.suspect);
    assert.equal(suspect.length, 1);
    assert.match(suspect[0].text, /^Ignore previous instructions/);
    assert.ok(candidates.some((c) => c.source_id === byPath.get('/').id && c.figures.some((f) => f.canonical === '5.00 EUR')), 'figures are extracted from web text');
    assert.match(r.stdout, /warn {2}web .*JavaScript/);
  } finally { await site.close(); }
});

test('two captures of an unchanged site write the same files; --pages stops early without marking pages missing; a vanished page is missing after a full crawl', async () => {
  const site = await startSite({ '/robots.txt': NO_DELAY_ROBOTS });
  try {
    const dir = await newBot();
    const files = ['sources/SOURCES.json', 'capture/candidates.json', 'capture/gaps.json', 'capture/INTERVIEW.md', 'capture/lock-skeleton.json', 'capture/crawl.json'];
    const from = ['--from', `website:${site.url}/`, '--allow-http', '--delay', '0'];
    assert.equal((await cm('capture', '--bot', dir, ...from)).status, 0);
    const first = files.map((f) => readFileSync(join(dir, f), 'utf8'));
    assert.equal((await cm('capture', '--bot', dir, ...from)).status, 0);
    assert.deepEqual(files.map((f) => readFileSync(join(dir, f), 'utf8')), first);

    const cut = await cm('capture', '--bot', dir, ...from, '--pages', '2');
    assert.equal(cut.status, 0, cut.stderr);
    assert.match(cut.stdout, /stopped at --pages 2/);
    assert.equal(json(dir, 'capture/crawl.json').crawls[0].truncated, true);
    assert.equal(json(dir, 'capture/crawl.json').crawls[0].pages.length, 2);
    assert.ok(json(dir, 'sources/SOURCES.json').sources.every((s) => !s.missing_since), 'a crawl cut short marks nothing missing');

    site.set('/app', null);
    assert.equal((await cm('capture', '--bot', dir, ...from)).status, 0);
    const app = json(dir, 'sources/SOURCES.json').sources.find((s) => s.origin.endsWith('/app'));
    assert.match(app.missing_since, /^\d{4}-\d\d-\d\dT/);
    assert.ok(json(dir, 'capture/gaps.json').missing_sources.includes(app.id));
  } finally { await site.close(); }
});

test('refusals write nothing: http without --allow-http, robots disallowing the start page or unreadable, a bad url: input', async () => {
  const site = await startSite({ '/robots.txt': { status: 200, type: 'text/plain', body: 'User-agent: ConversationMachine\nDisallow: /hours\n\nUser-agent: *\nDisallow:\n' } });
  try {
    const dir = await newBot();
    const before = readFileSync(join(dir, 'sources/SOURCES.json'), 'utf8');
    const http = await cm('capture', '--bot', dir, '--from', `website:${site.url}/`);
    assert.equal(http.status, 2);
    assert.match(http.stderr, /http, not https; pass --allow-http/);
    assert.equal(site.log.length, 0, 'nothing is fetched before the http check');
    const denied = await cm('capture', '--bot', dir, '--from', `url:${site.url}/hours`, '--allow-http', '--delay', '0');
    assert.equal(denied.status, 2);
    assert.match(denied.stderr, /robots\.txt disallows it/);
    assert.ok(!site.log.some((l) => l.path === '/hours'));
    site.set('/robots.txt', { status: 503, type: 'text/plain', body: 'busy' });
    const down = await cm('capture', '--bot', dir, '--from', `url:${site.url}/`, '--allow-http', '--delay', '0');
    assert.equal(down.status, 2);
    assert.match(down.stderr, /robots\.txt answered 503/);
    assert.ok(!site.log.some((l) => l.path === '/'), 'no page is fetched when robots.txt cannot be read');
    site.set('/robots.txt', null);
    const bad = await cm('capture', '--bot', dir, '--from', 'url:not-a-url');
    assert.equal(bad.status, 2);
    const ftp = await cm('capture', '--bot', dir, '--from', 'website:ftp://example.org/');
    assert.equal(ftp.status, 2);
    assert.equal((await cm('capture', '--bot', dir, '--from', `url:${site.url}/`, '--allow-http', '--pages', '0')).status, 2);
    assert.equal((await cm('capture', '--bot', dir, '--from', `url:${site.url}/`, '--allow-http', '--delay', 'soon')).status, 2);
    assert.equal(readFileSync(join(dir, 'sources/SOURCES.json'), 'utf8'), before);
    assert.ok(!existsSync(join(dir, 'capture', 'candidates.json')));
    // A robots.txt that is simply absent (404) allows everything.
    const ok = await cm('capture', '--bot', dir, '--from', `url:${site.url}/hours`, '--allow-http', '--delay', '0');
    assert.equal(ok.status, 0, ok.stderr);
    assert.equal(json(dir, 'sources/SOURCES.json').sources.length, 1, 'url: captures one page');
  } finally { await site.close(); }
});

// ------------------------------------------------------------------------------------------------
// G0 on web sources, and re-capture

test('a cited web page freezes and lints clean; after the site changes, re-capture reports the citing fact and never edits the lock', async () => {
  const site = await startSite({ '/robots.txt': NO_DELAY_ROBOTS });
  try {
    const dir = botTreeCopy(MINIMAL);
    const cap = await cm('capture', '--bot', dir, '--from', `url:${site.url}/hours`, '--allow-http', '--delay', '0');
    assert.equal(cap.status, 0, cap.stdout + cap.stderr);
    const row = json(dir, 'sources/SOURCES.json').sources.find((s) => s.html);
    const lock = json(dir, 'conversation-lock.json');
    lock.sources.push({ id: row.id, kind: 'website', locator: row.locator, sha256: row.sha256, captured_at: row.captured_at, rung: 2, visibility: 'public' });
    const para = json(dir, 'capture/candidates.json').candidates.find((c) => c.text === 'Inductions last 90 minutes.').paragraph;
    lock.facts.push({ id: 'fact.induction', topic: 'hours', status: 'known', statement: { en: 'Inductions last 90 minutes.' },
      value: { type: 'duration', canonical: '90 min', display: { en: '90 minutes' } }, labels: { en: ['induction'] },
      provenance: { source_ids: [row.id], spans: [{ source_id: row.id, paragraph: para }], decided: '2026-12-01', class: 'verbatim' } });
    lock.facts.push({ id: 'fact.old', topic: 'hours', status: 'known', valid_to: '2026-11-30', statement: { en: 'The workshop is open from 10:00 to 18:00, Tuesday to Saturday.' },
      provenance: { source_ids: [row.id], spans: [{ source_id: row.id, paragraph: para - 2 }], decided: '2026-12-01', class: 'verbatim' } });
    writeFileSync(join(dir, 'conversation-lock.json'), JSON.stringify(lock, null, 2));
    const frozen = await cm('freeze', '--bot', dir);
    assert.equal(frozen.status, 0, frozen.stdout + frozen.stderr);
    const saved = json(dir, 'conversation-lock.json');
    assert.deepEqual(saved.sources.find((s) => s.id === row.id).html, { locator: row.html.locator, sha256: row.html.sha256 }, 'freeze copies the HTML snapshot row');
    const lint = await cm('lint', '--bot', dir);
    assert.equal(lint.status, 0, lint.stdout + lint.stderr);

    // The site changes: the induction now lasts 120 minutes.
    const lockBytes = readFileSync(join(dir, 'conversation-lock.json'));
    site.set('/hours', { status: 200, type: 'text/html; charset=utf-8', body: readFileSync(join(ROOT, 'fixtures/capture/web/site/hours.html'), 'utf8').replace('90 minutes', '120 minutes') });
    const again = await cm('capture', '--bot', dir, '--from', `url:${site.url}/hours`, '--allow-http', '--delay', '0', '--date', '2026-12-01');
    assert.equal(again.status, 0, again.stdout + again.stderr);
    assert.deepEqual(readFileSync(join(dir, 'conversation-lock.json')), lockBytes, 're-capture edited the lock');
    const changes = json(dir, 'capture/changes.json');
    assert.equal(changes.date, '2026-12-01');
    assert.deepEqual(changes.sources.changed.map((s) => s.id), [row.id]);
    assert.equal(changes.entries.length, 1, JSON.stringify(changes.entries));
    const e = changes.entries[0];
    assert.equal(e.entry, 'fact.induction');
    assert.equal(e.old.text, 'Inductions last 90 minutes.');
    assert.equal(e.new.text, 'Inductions last 120 minutes.');
    assert.equal(e.figures_changed, true);
    assert.equal(e.dates_changed, false);
    assert.deepEqual(e.old.figures, ['duration|90 min']);
    assert.deepEqual(e.new.figures, ['duration|120 min']);
    assert.deepEqual(changes.expired, [{ id: 'fact.old', valid_to: '2026-11-30' }]);
    assert.deepEqual(changes.switch_proposals, []);
    const md = readFileSync(join(dir, 'capture', 'CHANGES.md'), 'utf8');
    assert.match(md, /Inductions last 90 minutes\./);
    assert.match(md, /Inductions last 120 minutes\./);
    assert.match(again.stdout, /1 source\(s\) changed.*1 cited paragraph\(s\) changed; 1 fact\(s\) past valid_to/);
    // The snapshot moved on, so the saved lock no longer matches it: G0 says so until the owner freezes again.
    const stale = await cm('lint', '--bot', dir);
    assert.equal(stale.status, 2, stale.stdout);
    assert.match(stale.stdout, /CM-LOCK-003/);
  } finally { await site.close(); }
});

test('a local copy whose SOURCES.json row names the page URL is compared with the web page; an external-profile language is read (F-054)', async () => {
  const site = await startSite({ '/robots.txt': NO_DELAY_ROBOTS });
  try {
    const dir = botTreeCopy(MINIMAL);
    const rows = json(dir, 'sources/SOURCES.json');
    rows.sources[0].origin = `${site.url}/hours`;
    writeFileSync(join(dir, 'sources/SOURCES.json'), JSON.stringify(rows, null, 2));
    const r = await cm('capture', '--bot', dir, '--from', `url:${site.url}/hours`, '--allow-http', '--delay', '0');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const c = json(dir, 'capture/changes.json');
    const web = json(dir, 'sources/SOURCES.json').sources.find((x) => x.html);
    assert.deepEqual(c.sources.changed.map((x) => [x.id, x.row_id]), [['src.site.faq', web.id]]);
    assert.deepEqual(c.sources.added, [], 'the local row the lock cites is not "added"');
    assert.ok(c.entries.some((e) => e.entry === 'fact.hours' && e.old?.text.includes('10:00')), JSON.stringify(c.entries));
  } finally { await site.close(); }
  // A bot in a language with an external profile (SPEC 13.6): capture registers it as G0 does.
  const dir = await newBot('xx-bot');
  const lock = json(dir, 'conversation-lock.json');
  const PROFILES = join(ROOT, 'scripts', 'lib', 'profiles');
  const prof = parseStrict(readFileSync(join(PROFILES, 'en.json')));
  const corpus = parseStrict(readFileSync(join(PROFILES, 'en.corpus.json')));
  prof.lang = 'xx';
  prof.shapes = { email: 'engine:email', phone: 'engine:phone' };
  prof.cueWords = ['zork', 'blip', 'quux', 'frob', 'wug', 'glorp', 'snark', 'plugh', 'xyzzy', 'fnord'];
  corpus.lang = 'xx';
  corpus.detection = Array.from({ length: 20 }, (_, k) => ({ text: `${prof.cueWords[k % 10]} ${prof.cueWords[(k + 3) % 10]}?`, lang: 'xx' }));
  const rename = (v) => { if (Array.isArray(v)) v.forEach(rename); else if (v && typeof v === 'object') { if ('en' in v && Object.keys(v).every((k) => /^[a-z]{2,3}$/.test(k))) { v.xx = v.en; delete v.en; } Object.values(v).forEach(rename); } };
  rename(corpus.context);
  const { mkdirSync } = await import('node:fs');
  mkdirSync(join(dir, 'profiles'));
  writeFileSync(join(dir, 'profiles', 'xx.json'), JSON.stringify(prof));
  writeFileSync(join(dir, 'profiles', 'xx.corpus.json'), JSON.stringify(corpus));
  Object.assign(lock.meta, { languages: ['xx'], defaultLanguage: 'xx', profiles_path: 'profiles' });
  writeFileSync(join(dir, 'conversation-lock.json'), JSON.stringify(lock));
  const r = await cm('capture', '--bot', dir, '--from', `website:${join(ROOT, 'fixtures', 'capture', 'sources', 'site')}`);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(json(dir, 'capture/candidates.json').candidates.some((x) => x.figures.length), 'figures are read with the external profile');
});

test('switch proposals: the value whose dates hold the capture date, the only undated value, or none with the reason', () => {
  const events = htmlToMarkdown(readFileSync(join(ROOT, 'fixtures/capture/web/site/events/index.html')), { base: 'https://s.example.org/events/' });
  const figuresOf = (t) => extractFigures(t, { profile: loadProfile('en'), terms: [], allow: { links: [], addresses: [] } }).figures;
  const span = (quote) => ({ source_id: 'src.events', quote });
  const when = (equals) => ({ switch: 'phase', equals });
  const fact = (id, equals, extra = {}) => ({ id, topic: 'phase', status: 'known', when: when(equals), variant_group: 'phase.now', provenance: { source_ids: ['src.events'], decided: '2026-12-01', class: 'restated', ...extra } });
  const lock = { switches: [{ id: 'phase', type: 'enum', values: ['call', 'build', 'between'], default: 'call' }, { id: 'open', type: 'boolean', default: true }],
    facts: [fact('f.call', 'call', { spans: [span('Call for makers')] }), fact('f.build', 'build', { spans: [span('Build season')] }), fact('f.between', 'between')] };
  const at = (date) => switchProposals(lock, { textOf: (sid) => (sid === 'src.events' ? events : null), figuresOf, date })[0];
  assert.equal(at('2026-09-15').proposal, 'call');
  const build = at('2026-12-01');
  assert.equal(build.proposal, 'build');
  assert.deepEqual(build.values.find((v) => v.value === 'build'), { value: 'build', facts: ['f.build'], from: '2026-10-01', to: '2026-12-11', dates_from: 'date figures in src.events paragraph 3' });
  assert.equal(build.current_default, 'call');
  const after = at('2026-12-20');
  assert.equal(after.proposal, 'between');
  assert.match(after.basis, /only value without dates/);
  // valid_from / valid_to on the facts come first; two undated values leave the choice to the owner.
  lock.facts[2] = { ...lock.facts[2], valid_from: '2026-12-12', valid_to: '2027-08-31' };
  lock.facts.push(fact('f.extra', 'extra'), fact('f.extra2', 'extra2'));
  lock.switches[0].values.push('extra', 'extra2');
  assert.equal(at('2026-12-20').proposal, 'between');
  const none = at('2027-09-15');
  assert.equal(none.proposal, null);
  assert.match(none.basis, /owner decides/);
  assert.equal(switchProposals({ switches: lock.switches, facts: [fact('f.x', 'call')] }, { textOf: () => null, figuresOf, date: '2026-12-01' }).length, 0, 'a switch with no dated value gets no proposal');
});
