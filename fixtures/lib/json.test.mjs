// json.test.mjs — PLAN step 3: strict JSON parsing and canonical JSON (SPEC 6.1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStrict } from '../../scripts/lib/json.mjs';
import { canonicalize, canonicalHash } from '../../scripts/lib/canonical.mjs';

test('strict parse accepts ordinary JSON and keeps values', () => {
  assert.deepEqual(parseStrict('{"a":[1,2.5,-0.5e2,true,null,"x\\u00e9"],"b":{}}'), { a: [1, 2.5, -50, true, null, 'xé'], b: {} });
  assert.deepEqual(parseStrict(Buffer.from('[]')), []);
});

test('duplicate keys are rejected, at any depth', () => {
  assert.throws(() => parseStrict('{"a":1,"a":2}'), /duplicate key/);
  assert.throws(() => parseStrict('{"x":{"b":1,"b":1}}'), /duplicate key/);
});

test('lone surrogates are rejected, escaped or raw', () => {
  assert.throws(() => parseStrict('"\\ud800"'), /lone surrogate/);
  assert.throws(() => parseStrict('"\\udc00x"'), /lone surrogate/);
  assert.doesNotThrow(() => parseStrict('"\\ud83d\\ude00"'));
});

test('invalid UTF-8 and a byte order mark are rejected', () => {
  assert.throws(() => parseStrict(Buffer.from([0x22, 0xc3, 0x28, 0x22])), /UTF-8/);
  assert.throws(() => parseStrict(Buffer.from([0xef, 0xbb, 0xbf, 0x7b, 0x7d])), /byte order mark/);
});

test('syntax errors are rejected: trailing commas, comments, single quotes, leading zeros, trailing data', () => {
  for (const bad of ['{"a":1,}', '[1,]', '// c\n{}', "{'a':1}", '01', '{} {}', '{"a" 1}', '"\t"', 'NaN']) {
    assert.throws(() => parseStrict(bad), undefined, bad);
  }
});

test('canonicalising a shuffled-key object gives identical bytes and hash', () => {
  const a = { b: 1, a: { d: [3, { z: 1, y: 2 }], c: 'é' }, 'é': 0 };
  const b = { 'é': 0, a: { c: 'é', d: [3, { y: 2, z: 1 }] }, b: 1 };
  assert.equal(canonicalize(a), canonicalize(b));
  assert.equal(canonicalHash(a), canonicalHash(b));
  assert.ok(canonicalize(a).endsWith('}\n'));
  assert.ok(!canonicalize(a).includes('\r'));
});

test('canonical form: keys by UTF-16 code unit, arrays in order, shortest numbers, two-space indent', () => {
  assert.equal(canonicalize({ b: [2, 1], B: 1.50, a: -0 }), '{\n  "B": 1.5,\n  "a": 0,\n  "b": [\n    2,\n    1\n  ]\n}\n');
});
