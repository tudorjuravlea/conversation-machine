// bot.ts — what one bot is to the runtime (SPEC 16.8): the runtime lock, its hash, the app manifest hash, copy and
// system prompts per language, and the generated tool table (zod schemas from derived/tools.ts and components.ts).
// Generic: the app builds its one Bot in lib/app-bot.ts from `generated/`; tests build others from fixtures.
import type { z } from 'zod';
import { canonicalize, sha256 } from '@engine/canonical.mjs';
import { setExternalProfiles } from '@engine/text.mjs';
import { contentText } from '@engine/facts.mjs';

export type ActionDef = { readonly id: string; readonly kind: string; readonly gesture: boolean; readonly commitment: string | null };
export type ToolEntry = {
  readonly kind: 'lock' | 'facts' | 'show';
  readonly callableBy: readonly string[];
  readonly inputSchema: z.ZodType;
  readonly outputSchema: z.ZodType;
  readonly component?: string;
  readonly componentKind?: string;
  readonly propsSchema?: z.ZodType;
  readonly actions?: readonly ActionDef[];
  readonly caps?: { readonly max_bytes: number; readonly max_depth: number; readonly max_items: number; readonly max_string: number };
  readonly allowedStates?: readonly string[];
};
// The lock is lock-schema JSON; the runtime reads it through the engine modules, which are untyped.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Lock = any;
export type Bot = {
  lock: Lock;
  lockHash: string;
  manifestHash: string;
  engineVersion: string;
  languages: string[];
  prompts: Record<string, string>;
  tools: Record<string, ToolEntry>;
};
export type Bundle = { lockHash: string; lock: Lock; prompts: Record<string, string>; externalProfiles?: Record<string, unknown> };

export function makeBot(args: {
  bundle: Bundle;
  manifest: unknown;
  lockTools: Record<string, ToolEntry>;
  showTools: Record<string, ToolEntry>;
}): Bot {
  const { bundle, manifest, lockTools, showTools } = args;
  setExternalProfiles(new Map(Object.entries(bundle.externalProfiles ?? {})));
  const m = manifest as { generator?: { version?: string } };
  return {
    lock: bundle.lock,
    lockHash: bundle.lockHash,
    manifestHash: sha256(Buffer.from(canonicalize(manifest), 'utf8')),
    engineVersion: m.generator?.version ?? '0.0.0',
    languages: [...bundle.lock.meta.languages],
    prompts: bundle.prompts,
    tools: { ...lockTools, ...showTools },
  };
}

/** An approved content text (SPEC 6.4.10), the same function G2 reads. */
export function say(bot: Bot, key: string, lang: string): string {
  return contentText(bot.lock, key, lang) ?? '';
}
