// layout.tsx — the document shell, in the bot's default language. No remote fonts, scripts or images.
// PLAN step 60 (D-306): when the app was generated with a bot theme, generated/app-manifest.json says `theme: true` and
// the shell links /theme/theme.css (public/theme/, written by `cm generate`) after app/globals.css, so the theme only
// restyles. Without a theme (and in template mode) nothing is linked. docs/components/theme.md.
import type { ReactNode } from 'react';
import './globals.css';
import manifest from '@generated/app-manifest.json';
import { serverDeps } from '@/lib/server-deps';

export const metadata = { title: 'Chat' };

const themed = (manifest as { theme?: unknown }).theme === true;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={serverDeps().bot.lock.meta.defaultLanguage}>
      {themed ? <head><link rel="stylesheet" href="/theme/theme.css" /></head> : null}
      <body>{children}</body>
    </html>
  );
}
