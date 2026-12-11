// zod-emit.mjs — SchemaLite to zod source text (SPEC 6.3, 11.1). Deterministic: keys in the order the
// canonical lock gives them, two-space indentation, LF, no formatter.
//
// zodFor(schema, indent) -> a zod expression string:
//   object   z.object({ ... }).strict(), a property not in `required` gets .optional()
//   string   z.string() with .min/.max, .email() | .url() | an ISO date regex for `format`; enum -> z.enum([...])
//   integer  z.number().int() with .min/.max;  number  z.number() with .min/.max;  boolean  z.boolean()
//   array    z.array(items) with .min/.max;  { const }  z.literal(value)
// isEmptySchema(schema) -> true for an object with no properties: the "empty schema" CM-DERIVE-007 refuses.
const q = (s) => JSON.stringify(s);
const key = (k) => (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : q(k));

export function zodFor(s, indent = '') {
  if ('const' in s) return `z.literal(${q(s.const)})`;
  const next = `${indent}  `;
  switch (s.type) {
    case 'object': {
      const props = Object.entries(s.properties ?? {});
      if (!props.length) return 'z.object({}).strict()';
      const req = new Set(s.required ?? []);
      const lines = props.map(([k, v]) => `${next}${key(k)}: ${zodFor(v, next)}${req.has(k) ? '' : '.optional()'},`);
      return `z.object({\n${lines.join('\n')}\n${indent}}).strict()`;
    }
    case 'string': {
      if (s.enum) return `z.enum([${s.enum.map(q).join(', ')}])`;
      let e = 'z.string()';
      if (s.minLength !== undefined) e += `.min(${s.minLength})`;
      e += `.max(${s.maxLength})`;
      if (s.format === 'email') e += '.email()';
      if (s.format === 'uri') e += '.url()';
      if (s.format === 'date') e += '.regex(/^\\d{4}-\\d{2}-\\d{2}$/)';
      return e;
    }
    case 'integer':
    case 'number': {
      let e = s.type === 'integer' ? 'z.number().int()' : 'z.number()';
      if (s.minimum !== undefined) e += `.min(${s.minimum})`;
      if (s.maximum !== undefined) e += `.max(${s.maximum})`;
      return e;
    }
    case 'boolean': return 'z.boolean()';
    case 'array': {
      let e = `z.array(${zodFor(s.items, indent)})`;
      if (s.minItems !== undefined) e += `.min(${s.minItems})`;
      if (s.maxItems !== undefined) e += `.max(${s.maxItems})`;
      return e;
    }
    default: throw new Error(`not a SchemaLite type: ${s.type}`);
  }
}

export function isEmptySchema(s) {
  return !s || (s.type === 'object' && Object.keys(s.properties ?? {}).length === 0);
}
