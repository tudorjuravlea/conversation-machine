// Next.js configuration of the runtime template (SPEC 16.1). The app folder is its own root: no workspace inference
// from a parent lockfile, no telemetry dependency, no image optimiser, no remote anything. `agentRules: false` stops
// `next dev` writing an AGENTS.md into the app when it runs under a coding agent (S-01).
// 1.4.0 (SPEC 14.1, 6.4.23; PLAN step 34): the content security policy lets images load only from this app and from
// the hosts of the lock's image links (the engine's imageHosts over the bundled lock, the copy G1 derives), so no other
// image URL renders even if one reached a prop. In the engine's template folder (no generated/) the list is empty.
// Deployment (docs/components/deploy.md): the policy also allows scripts, styles, fonts and connections from this app
// only (no third-party script can load; Next.js's own inline bootstrap needs 'unsafe-inline', and `next dev` also
// 'unsafe-eval'), and every response carries HSTS, nosniff, X-Frame-Options DENY, no-referrer and a permissions
// policy that turns off the device APIs the chat never uses.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = import.meta.dirname;

export async function imageHostsOf(dir = root) {
  const bundle = join(dir, 'generated', 'bundle.json');
  if (!existsSync(bundle)) return [];
  const { imageHosts } = await import(join(dir, 'generated', 'engine', 'cards.mjs'));
  return imageHosts(JSON.parse(readFileSync(bundle, 'utf8')).lock);
}

/** A host that may stand in `img-src`: dot-separated LDH labels and a letter TLD, nothing else (M5-EVAL E5-07). */
const PLAIN_HOST = /^(?:(?:xn--)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

export function contentSecurityPolicy(hosts, { dev = false } = {}) {
  const plain = hosts.filter((h) => PLAIN_HOST.test(h));
  return [
    `img-src 'self'${plain.map((h) => ` https://${h}`).join('')}`,
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function securityHeaders(csp) {
  return [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'Referrer-Policy', value: 'no-referrer' },
    { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  ];
}

const csp = contentSecurityPolicy(await imageHostsOf(), { dev: process.env.NODE_ENV === 'development' });

/** @type {import('next').NextConfig} */
const config = {
  turbopack: { root },
  outputFileTracingRoot: root,
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
  agentRules: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders(csp) }];
  },
};

export default config;
