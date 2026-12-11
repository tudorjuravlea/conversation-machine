// json.mjs — the one strict JSON parser every gate uses (SPEC 6.1).
//
// parseStrict(input) takes a Buffer or a string and returns the value, or throws StrictJsonError.
// It rejects what JSON.parse lets through, so a reviewer and a gate can never read different values
// from the same bytes:
//   - invalid UTF-8 (Buffer input is decoded with a fatal decoder) and a byte order mark;
//   - duplicate object keys, at any depth;
//   - lone surrogates, written raw or as \u escapes;
//   - anything outside RFC 8259 (comments, trailing commas, single quotes, leading zeros, trailing data).
// readJsonStrict(path) reads a file and parses it.
import { readFileSync } from 'node:fs';

export class StrictJsonError extends Error {
  constructor(message, offset) {
    super(offset === undefined ? message : `${message} at offset ${offset}`);
    this.name = 'StrictJsonError';
    this.offset = offset;
  }
}

const DECODER = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export function parseStrict(input) {
  let text;
  if (typeof input === 'string') text = input;
  else {
    try {
      text = DECODER.decode(input);
    } catch {
      throw new StrictJsonError('invalid UTF-8');
    }
  }
  if (text.charCodeAt(0) === 0xfeff) throw new StrictJsonError('byte order mark is not allowed');
  let i = 0;
  const err = (m) => { throw new StrictJsonError(m, i); };
  const ws = () => { while (i < text.length && ' \t\n\r'.includes(text[i])) i++; };

  function str() {
    i++; // opening quote
    let out = '';
    for (;;) {
      if (i >= text.length) err('unterminated string');
      const c = text.charCodeAt(i);
      if (c === 0x22) { i++; break; }
      if (c < 0x20) err('control character in string');
      if (c === 0x5c) {
        const e = text[i + 1];
        const simple = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
        if (e in simple) { out += simple[e]; i += 2; continue; }
        if (e !== 'u') err('bad escape');
        const hex = text.slice(i + 2, i + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) err('bad \\u escape');
        out += String.fromCharCode(parseInt(hex, 16));
        i += 6;
        continue;
      }
      out += text[i];
      i++;
    }
    for (let k = 0; k < out.length; k++) {
      const c = out.charCodeAt(k);
      if (c >= 0xd800 && c <= 0xdbff) {
        const n = out.charCodeAt(k + 1);
        if (n >= 0xdc00 && n <= 0xdfff) { k++; continue; }
        err('lone surrogate');
      }
      if (c >= 0xdc00 && c <= 0xdfff) err('lone surrogate');
    }
    return out;
  }

  function num() {
    const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(i));
    if (!m) err('bad number');
    i += m[0].length;
    return Number(m[0]);
  }

  function value(depth) {
    if (depth > 256) err('nesting too deep');
    ws();
    const c = text[i];
    if (c === '{') {
      i++;
      const obj = {};
      const keys = new Set();
      ws();
      if (text[i] === '}') { i++; return obj; }
      for (;;) {
        ws();
        if (text[i] !== '"') err('expected a string key');
        const k = str();
        if (keys.has(k)) err(`duplicate key "${k}"`);
        keys.add(k);
        ws();
        if (text[i] !== ':') err('expected ":"');
        i++;
        const v = value(depth + 1);
        Object.defineProperty(obj, k, { value: v, enumerable: true, writable: true, configurable: true });
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; return obj; }
        err('expected "," or "}"');
      }
    }
    if (c === '[') {
      i++;
      const arr = [];
      ws();
      if (text[i] === ']') { i++; return arr; }
      for (;;) {
        arr.push(value(depth + 1));
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; return arr; }
        err('expected "," or "]"');
      }
    }
    if (c === '"') return str();
    if (c === '-' || (c >= '0' && c <= '9')) return num();
    for (const [lit, v] of [['true', true], ['false', false], ['null', null]]) {
      if (text.startsWith(lit, i)) { i += lit.length; return v; }
    }
    return err('unexpected token');
  }

  const v = value(0);
  ws();
  if (i !== text.length) err('trailing data');
  return v;
}

export function readJsonStrict(path) {
  return parseStrict(readFileSync(path));
}

/** Resolve an RFC 6901 JSON Pointer in a value; undefined when a step is missing. "" is the whole value. */
export function getPointer(value, pointer) {
  if (pointer === '' || pointer === undefined) return value;
  let cur = value;
  for (const raw of pointer.split('/').slice(1)) {
    const seg = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (cur === null || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, seg)) return undefined;
    cur = cur[seg];
  }
  return cur;
}
