// The brand theme hook (PLAN step 60, D-306; docs/components/theme.md): the layout links /theme/theme.css only when
// generated/app-manifest.json says `theme: true`, after app/globals.css, and the content security policy needs no
// change for it (styles and fonts from this app only).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { contentSecurityPolicy } from '@/next.config.mjs';

async function layoutWith(manifest: Record<string, unknown>) {
  vi.resetModules();
  vi.doMock('@generated/app-manifest.json', () => ({ default: manifest }));
  vi.doMock('@/lib/server-deps', () => ({ serverDeps: () => ({ bot: { lock: { meta: { defaultLanguage: 'en' } } } }) }));
  const { default: RootLayout } = await import('@/app/layout');
  return renderToStaticMarkup(createElement(RootLayout, null, createElement('main', null, 'hi')));
}

describe('brand theme', () => {
  beforeEach(() => { vi.doUnmock('@generated/app-manifest.json'); vi.doUnmock('@/lib/server-deps'); });

  it('an app generated without a theme links no theme stylesheet', async () => {
    const html = await layoutWith({ lockHash: 'x', files: [] });
    expect(html).not.toContain('/theme/theme.css');
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<main>hi</main>');
  });

  it('only `theme: true` links the theme, once, from this app', async () => {
    for (const theme of ['true', 1, {}, '/theme/theme.css']) expect(await layoutWith({ theme })).not.toContain('/theme/theme.css');
    const html = await layoutWith({ lockHash: 'x', files: [], theme: true });
    expect(html.match(/<link [^>]*>/g)).toEqual(['<link rel="stylesheet" href="/theme/theme.css"/>']);
  });

  it('the content security policy already allows the theme and its fonts, and no other origin', () => {
    const csp = contentSecurityPolicy([]);
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("font-src 'self'");
    expect(csp).not.toMatch(/font-src[^;]*(https?:|data:|\*)/);
    expect(csp).not.toMatch(/style-src[^;]*(https?:|data:|\*)/);
  });

  // PLAN step 64, D-323: the template draws approved text as approved, so a theme that may not change letters is not
  // overridden by a template that does. rowLabel (components/widgets/types.ts) is the one place a label is capitalised.
  it('the template CSS changes no letters: no text-transform other than none, no content string, in any .css file', () => {
    const root = new URL('../../', import.meta.url).pathname;
    const files: string[] = [];
    const walk = (d: string) => {
      for (const n of readdirSync(d, { withFileTypes: true })) {
        if (['node_modules', '.next', 'generated', 'public'].includes(n.name)) continue;
        if (n.isDirectory()) walk(`${d}${n.name}/`);
        else if (n.name.endsWith('.css')) files.push(`${d}${n.name}`);
      }
    };
    walk(root);
    expect(files.some((f) => f.endsWith('/app/globals.css'))).toBe(true);
    for (const f of files) {
      const css = readFileSync(f, 'utf8');
      for (const m of css.matchAll(/(?<![-\w])text-transform\s*:\s*([^;}]*)/gi)) expect(m[1].trim(), f).toBe('none');
      for (const m of css.matchAll(/(?<![-\w])content\s*:\s*([^;}]*)/gi)) expect(m[1].trim(), f).toMatch(/^(none|normal|""|'')$/);
    }
  });
});
