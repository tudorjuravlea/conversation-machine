// scenario.ts — a small builder for scenarios written in tests.
import type { Scenario, Exchange } from '../replay/runner';

export function scenario(id: string, exchanges: Exchange[], over: Partial<Scenario> = {}): Scenario {
  return {
    scenarioVersion: '1.0.0', id, sim: [], language: 'en', clock: '2026-03-07T10:00:00Z', switches: {}, backend: 'seed/default.json',
    exchanges, expect: { endState: 'free', commits: [], refusals: [], neverSent: [] }, ...over,
  };
}

export const SLOT_PICK = [{ toolCalls: [{ tool: 'show_slot_picker', input: { lead: 'Here are the next induction slots.' } }], finish: 'tool-calls' as const }, { text: '', finish: 'stop' as const }];
