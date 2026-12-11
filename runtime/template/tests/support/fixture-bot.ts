// fixture-bot.ts — template mode only: a Bot from `.fixture/<name>/generated/` (written by global-setup.ts).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeBot, type Bot } from '@/lib/bot';

const here = import.meta.dirname;
export const ENGINE_ROOT = join(here, '..', '..', '..', '..');

/** `edit` changes the bundled lock before the bot is made (a variant that changes no tool or schema, such as voice). */
export async function fixtureBot(name: 'makerspace' | 'features' | 'external-es' | 'presets', edit?: (lock: never) => void): Promise<Bot> {
  const dir = join(here, '..', '..', '.fixture', name, 'generated');
  const bundle = JSON.parse(readFileSync(join(dir, 'bundle.json'), 'utf8'));
  edit?.(bundle.lock as never);
  const manifest = JSON.parse(readFileSync(join(dir, 'app-manifest.json'), 'utf8'));
  const { lockTools } = await import(join(dir, 'tools.ts'));
  const { showTools } = await import(join(dir, 'components.ts'));
  return makeBot({ bundle, manifest, lockTools, showTools });
}

export function readJson(rel: string): unknown {
  return JSON.parse(readFileSync(join(ENGINE_ROOT, rel), 'utf8'));
}
