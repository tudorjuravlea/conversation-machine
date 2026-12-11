// The emitted zod for every SchemaLite keyword gives the same accept/reject verdicts as ajv on a 30-case table
// (PLAN step 14; moved here from derivation because the template has zod and TypeScript). The zod source is the
// derivation's own (scripts/lib/derive/zod-emit.mjs), evaluated with the template's zod pin.
import { it, expect } from 'vitest';
import { z } from 'zod';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { zodFor } from '../../../scripts/lib/derive/zod-emit.mjs';
import { ENGINE_ROOT } from './support/fixture-bot';

const require = createRequire(join(ENGINE_ROOT, 'package.json'));
const Ajv2020 = require('ajv/dist/2020.js');
const addFormats = require('ajv-formats');
const ajv = new Ajv2020({ strict: false });
addFormats(ajv);

const S = (maxLength = 20, extra: object = {}) => ({ type: 'string', maxLength, ...extra });
const obj = (properties: object, required: string[] = []) => ({ type: 'object', additionalProperties: false, properties, required });
// [keyword, schema, value, expected verdict]
const CASES: [string, object, unknown, boolean][] = [
  ['string maxLength ok', S(3), 'abc', true],
  ['string maxLength over', S(3), 'abcd', false],
  ['string minLength under', S(5, { minLength: 2 }), 'a', false],
  ['string minLength ok', S(5, { minLength: 2 }), 'ab', true],
  ['string type', S(), 7, false],
  ['string enum in', S(10, { enum: ['a', 'b'] }), 'b', true],
  ['string enum out', S(10, { enum: ['a', 'b'] }), 'c', false],
  ['format email ok', S(60, { format: 'email' }), 'ana@example.org', true],
  ['format email bad', S(60, { format: 'email' }), 'ana at example', false],
  ['format date ok', S(20, { format: 'date' }), '2026-03-14', true],
  ['format date bad', S(20, { format: 'date' }), '14/03/2026', false],
  ['format uri ok', S(80, { format: 'uri' }), 'https://makerspace.example.org/', true],
  ['format uri bad', S(80, { format: 'uri' }), 'not a uri', false],
  ['integer ok', { type: 'integer', minimum: 1, maximum: 9 }, 5, true],
  ['integer fraction', { type: 'integer' }, 1.5, false],
  ['integer minimum', { type: 'integer', minimum: 1 }, 0, false],
  ['integer maximum', { type: 'integer', maximum: 9 }, 10, false],
  ['number ok', { type: 'number', minimum: 0 }, 2.5, true],
  ['number minimum', { type: 'number', minimum: 0 }, -0.5, false],
  ['boolean ok', { type: 'boolean' }, false, true],
  ['boolean type', { type: 'boolean' }, 'false', false],
  ['array ok', { type: 'array', items: S(5), maxItems: 2 }, ['a'], true],
  ['array maxItems', { type: 'array', items: S(5), maxItems: 2 }, ['a', 'b', 'c'], false],
  ['array minItems', { type: 'array', items: S(5), minItems: 1 }, [], false],
  ['array items', { type: 'array', items: S(5) }, [1], false],
  ['object ok', obj({ a: S() }, ['a']), { a: 'x' }, true],
  ['object required', obj({ a: S() }, ['a']), {}, false],
  ['object additional', obj({ a: S() }), { a: 'x', b: 'y' }, false],
  ['object optional absent', obj({ a: S(), b: S() }, ['a']), { a: 'x' }, true],
  ['const', { const: 'fixed' }, 'other', false],
];

it('30 cases: zod and ajv agree', () => {
  expect(CASES.length).toBe(30);
  for (const [name, schema, value, want] of CASES) {
    const src = zodFor(schema, '');
    const zs = new Function('z', `return ${src};`)(z) as z.ZodType;
    const a = ajv.compile(schema)(value);
    const zr = zs.safeParse(value).success;
    expect([name, a], src).toEqual([name, want]);
    expect([name, zr], src).toEqual([name, want]);
  }
});
