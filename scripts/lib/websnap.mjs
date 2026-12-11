// websnap.mjs — where a captured web page is stored and what its source id is (SPEC 7.2; D-082). Pure.
//
// webNames(href) -> { hostDir, locator, htmlLocator, id }, a function of the page URL alone (so crawl order never
// changes it): sources/website/<host>[_<port>]/<slug>-<hash>.md and .html, flat (no folder per path segment), the slug
// lower-case ASCII of at most 40 characters and the hash the first 10 hex of sha256(href); the id is
// src.site.<host slug>.<slug>-<hash>, at most 64 characters. Two URLs that differ only by case or by characters the
// slug drops still get different names, on any filesystem.
// WEB_SNAPSHOT matches a locator of that shape; G0 requires such a source to keep its HTML snapshot (CM-LOCK-045).
import { sha256 } from './canonical.mjs';

export const WEB_SNAPSHOT = /^website\/[A-Za-z0-9._-]+\/[a-z0-9.-]+-[0-9a-f]{10}\.md$/;

export const hostDir = (u) => `${u.hostname.replace(/[^A-Za-z0-9.-]/g, '_')}${u.port ? `_${u.port}` : ''}`;

const words = (s) => s.toLowerCase().replace(/%[0-9a-f]{2}/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function webNames(href) {
  const u = new URL(href);
  const h = sha256(u.href).slice(0, 10);
  const slug = u.pathname.split('/').map(words).filter(Boolean).join('.').slice(0, 40).replace(/[.-]+$/, '') || 'index';
  const dir = hostDir(u);
  const core = `${words(u.hostname)}${u.port ? `-${u.port}` : ''}.${slug}`.slice(0, 44).replace(/[.-]+$/, '');
  return { hostDir: dir, locator: `website/${dir}/${slug}-${h}.md`, htmlLocator: `website/${dir}/${slug}-${h}.html`, id: `src.site.${core}-${h}` };
}
