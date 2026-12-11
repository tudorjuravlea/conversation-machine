// schema-lite.mjs — the SchemaLite meta-check (SPEC 6.3, CM-LOCK-011).
//
// validateSchemaLite(schema, pointer) -> [{ pointer, message }]. SchemaLite is the JSON Schema subset
// that maps one to one to zod:
//   object   properties, required (each a declared property), additionalProperties: false (mandatory)
//   string   maxLength (mandatory), minLength, enum (strings), format in email | date | uri
//   integer, number   minimum, maximum
//   boolean
//   array    items (mandatory), minItems, maxItems
//   { const: value }
// `description` is allowed everywhere as an annotation. Anything else ($ref, oneOf, anyOf, allOf,
// pattern, additionalProperties: true, an unknown key) is refused.

const ALLOWED = {
  object: ['type', 'properties', 'required', 'additionalProperties', 'description'],
  string: ['type', 'maxLength', 'minLength', 'enum', 'format', 'description'],
  integer: ['type', 'minimum', 'maximum', 'description'],
  number: ['type', 'minimum', 'maximum', 'description'],
  boolean: ['type', 'description'],
  array: ['type', 'items', 'minItems', 'maxItems', 'description'],
};
const FORMATS = new Set(['email', 'date', 'uri']);
const isInt = (v) => Number.isInteger(v) && v >= 0;

export function validateSchemaLite(s, pointer = '') {
  const errs = [];
  const err = (p, m) => errs.push({ pointer: p, message: m });
  if (!s || typeof s !== 'object' || Array.isArray(s)) return [{ pointer, message: 'a SchemaLite schema must be an object' }];
  if ('const' in s) {
    for (const k of Object.keys(s)) if (!['const', 'description'].includes(k)) err(`${pointer}/${k}`, `key "${k}" is not allowed beside const`);
    return errs;
  }
  const allowed = ALLOWED[s.type];
  if (!allowed) return [{ pointer: `${pointer}/type`, message: `type "${s.type}" is not a SchemaLite type` }];
  for (const k of Object.keys(s)) if (!allowed.includes(k)) err(`${pointer}/${k}`, `key "${k}" is not allowed in a SchemaLite ${s.type}`);
  if (s.type === 'object') {
    if (s.additionalProperties !== false) err(`${pointer}/additionalProperties`, 'additionalProperties: false is mandatory');
    const props = s.properties ?? {};
    if (typeof props !== 'object' || Array.isArray(props)) err(`${pointer}/properties`, 'properties must be an object');
    else for (const [k, v] of Object.keys(props).sort().map((k) => [k, props[k]])) errs.push(...validateSchemaLite(v, `${pointer}/properties/${k}`));
    if (s.required !== undefined) {
      if (!Array.isArray(s.required)) err(`${pointer}/required`, 'required must be an array');
      else for (const r of s.required) if (!(r in props)) err(`${pointer}/required`, `required "${r}" is not a declared property`);
    }
  }
  if (s.type === 'string') {
    if (!isInt(s.maxLength) || s.maxLength < 1) err(`${pointer}/maxLength`, 'a string needs a positive integer maxLength');
    if (s.minLength !== undefined && !isInt(s.minLength)) err(`${pointer}/minLength`, 'minLength must be a non-negative integer');
    if (s.enum !== undefined && (!Array.isArray(s.enum) || !s.enum.every((x) => typeof x === 'string'))) err(`${pointer}/enum`, 'enum must list strings');
    if (s.format !== undefined && !FORMATS.has(s.format)) err(`${pointer}/format`, `format "${s.format}" is not one of email, date, uri`);
  }
  if (s.type === 'integer' || s.type === 'number') {
    for (const k of ['minimum', 'maximum']) if (s[k] !== undefined && typeof s[k] !== 'number') err(`${pointer}/${k}`, `${k} must be a number`);
  }
  if (s.type === 'array') {
    if (s.items === undefined) err(`${pointer}/items`, 'an array needs items');
    else errs.push(...validateSchemaLite(s.items, `${pointer}/items`));
    for (const k of ['minItems', 'maxItems']) if (s[k] !== undefined && !isInt(s[k])) err(`${pointer}/${k}`, `${k} must be a non-negative integer`);
  }
  return errs;
}

/** Resolve a JSON Pointer (with "*" for every array index) to the SchemaLite node it addresses, or null. */
export function schemaAt(schema, pointer) {
  let node = schema;
  for (const raw of pointer.split('/').slice(1)) {
    const seg = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (!node) return null;
    if (node.type === 'object' && node.properties && seg in node.properties) node = node.properties[seg];
    else if (node.type === 'array' && (seg === '*' || /^\d+$/.test(seg))) node = node.items;
    else return null;
  }
  return node;
}

/**
 * Structural acceptance between two SchemaLite schemas (M2-EVAL E2-04): null when every value valid under `source`
 * is valid under `target`, else the first reason (a JSON Pointer into `target` and a message). Conservative: a
 * bound that `target` sets and `source` leaves open is a failure, so a lock whose component cannot render its own
 * tool's output fails at G0, not at G3.
 */
export function acceptsSchema(target, source, pointer = '') {
  const no = (m) => ({ pointer, message: m });
  if (!target) return no('no schema');
  if (!source) return no('the source has no schema');
  if ('const' in target) return 'const' in source && JSON.stringify(source.const) === JSON.stringify(target.const) ? null : no('a const that the source does not pin');
  if ('const' in source) {
    const v = source.const;
    const t = target.type;
    const ok = (t === 'string' && typeof v === 'string' && (!target.enum || target.enum.includes(v)) && v.length <= (target.maxLength ?? Infinity) && v.length >= (target.minLength ?? 0))
      || (t === 'boolean' && typeof v === 'boolean') || ((t === 'number' || t === 'integer') && typeof v === 'number' && (t === 'number' || Number.isInteger(v)));
    return ok ? null : no(`the source const ${JSON.stringify(v)} does not fit`);
  }
  const st = source.type;
  if (target.type !== st && !(target.type === 'number' && st === 'integer')) return no(`type ${st} where ${target.type} is wanted`);
  const atMost = (k, tv, sv) => (tv === undefined || (sv !== undefined && sv <= tv) ? null : no(`${k} ${sv ?? 'unbounded'} exceeds ${tv}`));
  const atLeast = (k, tv, sv) => (tv === undefined || (sv !== undefined && sv >= tv) ? null : no(`${k} ${sv ?? 'unbounded'} is below ${tv}`));
  if (st === 'string') {
    if (target.enum && !(source.enum && source.enum.every((x) => target.enum.includes(x)))) return no('an enum the source does not keep to');
    if (target.format && target.format !== source.format) return no(`format ${target.format} that the source does not promise`);
    return atMost('maxLength', target.maxLength, source.maxLength) ?? atLeast('minLength', target.minLength, source.minLength);
  }
  if (st === 'integer' || st === 'number') return atLeast('minimum', target.minimum, source.minimum) ?? atMost('maximum', target.maximum, source.maximum);
  if (st === 'boolean') return null;
  if (st === 'array') {
    return atMost('maxItems', target.maxItems, source.maxItems) ?? atLeast('minItems', target.minItems, source.minItems)
      ?? acceptsSchema(target.items, source.items, `${pointer}/items`);
  }
  if (st === 'object') {
    const tp = target.properties ?? {};
    for (const k of Object.keys(source.properties ?? {}).sort()) {
      if (!(k in tp)) return no(`property ${k} of the source is not allowed`);
      const r = acceptsSchema(tp[k], source.properties[k], `${pointer}/properties/${k}`);
      if (r) return r;
    }
    for (const k of target.required ?? []) if (!(source.required ?? []).includes(k)) return no(`required ${k} that the source may leave out`);
    return null;
  }
  return no(`type ${st} is not SchemaLite`);
}
