// app-bot.ts — this app's one bot, from `generated/` (written by `cm generate`; never edited by hand).
import bundle from '@generated/bundle.json';
import manifest from '@generated/app-manifest.json';
import { lockTools } from '@generated/tools';
import { showTools } from '@generated/components';
import { makeBot, type Bundle, type ToolEntry } from './bot';

export const appBot = makeBot({
  bundle: bundle as unknown as Bundle,
  manifest,
  lockTools: lockTools as unknown as Record<string, ToolEntry>,
  showTools: showTools as unknown as Record<string, ToolEntry>,
});
