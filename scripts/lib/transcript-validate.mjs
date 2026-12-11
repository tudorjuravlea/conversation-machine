// transcript-validate.mjs — shape checks for transcripts (SPEC 12) and scenarios (SPEC 17.3).
//
// validateTranscript(t) -> [{ pointer, message }]: transcript.schema.json (ajv, strict, pinned), then
//   what a schema cannot state: every turn's `index` equals its array position, and every `by: model`
//   tool call's `step` indexes the turn's `steps`. G2 reports any of these as CM-TRACE-001.
// validateScenario(s) -> [{ pointer, message }]: scenario.schema.json.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const addFormats = require('ajv-formats');

const load = (name) => JSON.parse(readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8'));
let compiled = null;
function validators() {
  if (!compiled) {
    const ajv = new Ajv2020({ strict: true, allErrors: true, strictTypes: false, strictRequired: false });
    addFormats(ajv, ['date', 'date-time']);
    compiled = { transcript: ajv.compile(load('transcript.schema.json')), scenario: ajv.compile(load('scenario.schema.json')) };
  }
  return compiled;
}

const errs = (v) => v.errors.map((e) => ({ pointer: e.instancePath, message: `${e.message}${e.params?.additionalProperty ? ` (${e.params.additionalProperty})` : ''}` }));

export function validateTranscript(t) {
  const v = validators().transcript;
  if (!v(t)) return errs(v);
  const out = [];
  t.turns.forEach((turn, i) => {
    if (turn.index !== i) out.push({ pointer: `/turns/${i}/index`, message: `index ${turn.index} at position ${i}` });
    if (turn.role === 'assistant') turn.toolCalls.forEach((c, k) => {
      if (c.by === 'model' && c.step >= turn.steps.length) out.push({ pointer: `/turns/${i}/toolCalls/${k}/step`, message: `step ${c.step} is outside the turn's ${turn.steps.length} step(s)` });
    });
  });
  return out;
}

export function validateScenario(s) {
  const v = validators().scenario;
  return v(s) ? [] : errs(v);
}
