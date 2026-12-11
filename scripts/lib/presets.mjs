// presets.mjs — demo time presets (lock schema 1.7.0; PLAN step 62, D-310; SPEC 6.4.28). Pure; shared by transition.mjs
// (the runtime and the replay), G2, G3, the licence and attribution contexts and the runtime's fact call sites.
//
// A lock may declare `demo_presets`: [{ id, recogniser, date: "YYYY-MM-DD" | null, switches: { <switch>: value },
// content_ref, provenance }]. A visitor's message that a preset's recogniser matches makes that session answer as if it
// were another moment: facts are filtered by the preset's date (null: the clock date) and the session's switches are the
// deployment's switches overridden by the preset's. A preset with date null and no switches is the reset ("back to
// today"). Nothing else changes: the clock still drives session ids, token expiry, daily caps and timestamps.
//
//   presetsOf(lock)                 lock.demo_presets, or [] (a lock without it behaves exactly as before)
//   isReset(preset)                 date null and no switches
//   presetHit(lock, text, lang)     the first preset, in lock order, whose recogniser matches the text, or null
//   applyPreset(lock, ctx, preset)  sets ctx.switches and ctx.demo in place: ctx.demo = { preset, date, base } where
//                                   base is the deployment's switches (kept from the first preset); a reset restores
//                                   ctx.switches to base and deletes ctx.demo. Presets never stack: each is relative to
//                                   the deployment's switches.
//   factDate(ctx, clockDate)        the date facts are filtered by: the preset's date when one is in force, else the
//                                   clock date of the turn
//   startView(switches)             the fact view at the start of a transcript: { base, date: null, switches }
//   viewAfter(lock, view, turn)     the view after one transcript turn: a `preset` event sets it as applyPreset does;
//                                   any other turn leaves it unchanged. viewDate(view, at) is its date for a turn at `at`.
// The licence and attribution contexts (licence.mjs, certainty.mjs) walk the transcript with startView and viewAfter, so
// every earlier turn's facts are recomputed under the view it ran under; G2 checks (through the replay) that every
// preset event sits where a user turn fired that preset.
import { matchRecogniser, foldsFor } from './recognise.mjs';

export const presetsOf = (lock) => lock?.demo_presets ?? [];

export const isReset = (p) => p.date === null && Object.keys(p.switches ?? {}).length === 0;

export function presetHit(lock, text, lang) {
  if (!text) return null;
  for (const p of presetsOf(lock)) if (matchRecogniser(p.recogniser, text, lang, foldsFor(lock, lang)).hit) return p;
  return null;
}

export function applyPreset(lock, ctx, preset) {
  const base = ctx.demo?.base ?? ctx.switches ?? {};
  if (isReset(preset)) {
    ctx.switches = { ...base };
    delete ctx.demo;
  } else {
    ctx.switches = { ...base, ...preset.switches };
    ctx.demo = { preset: preset.id, date: preset.date ?? null, base: { ...base } };
  }
  return ctx;
}

export const factDate = (ctx, clockDate) => ctx?.demo?.date ?? clockDate;

export const startView = (switches) => ({ base: switches, date: null, switches });

export function viewAfter(lock, view, turn) {
  if (turn?.role !== 'event' || turn.kind !== 'preset') return view;
  const p = presetsOf(lock).find((x) => x.id === turn.preset);
  if (!p) return view;
  return isReset(p) ? { base: view.base, date: null, switches: { ...view.base } } : { base: view.base, date: p.date ?? null, switches: { ...view.base, ...p.switches } };
}

export const viewDate = (view, at) => view.date ?? String(at).slice(0, 10);
