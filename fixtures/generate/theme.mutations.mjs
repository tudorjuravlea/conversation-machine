// theme.mutations.mjs — planted one-line breaks of the brand theme hook (PLAN step 60, D-306). Each must make
// node --test 'fixtures/generate/theme.test.mjs' fail: a symlink followed, the size limit moved, another file type let
// through, a font's magic bytes not read, an @import, a CSS escape or a foreign url() let through, the manifest flag
// lost, a text-transform or a content string let through (PLAN step 64, D-323), or the flag written into an app without
// a theme. `cm mutate --suite fixtures/generate/theme.mutations.mjs`
// runs them.
export const GATE = 'generate';
export const TESTS = ['fixtures/generate/theme.test.mjs'];
const LIB = 'scripts/lib/generate.mjs';
export const MUTATIONS = [
  { id: 'symlink-followed', file: LIB, from: 'if (s.isSymbolicLink()) return bad(`${rel} is a symbolic link; theme files must be real files`);', to: 'if (false) return bad(`${rel} is a symbolic link; theme files must be real files`);' },
  { id: 'size-limit-moved', file: LIB, from: 'if (s.size > THEME_MAX_BYTES)', to: 'if (s.size > THEME_MAX_BYTES * 2)' },
  { id: 'other-type-allowed', file: LIB, from: '\\.(woff2|woff|txt)$/;', to: '\\.(woff2|woff|txt|ttf)$/;' },
  { id: 'magic-not-read', file: LIB, from: 'if (FONT_MAGIC[m[1]] && ', to: 'if (false && ' },
  { id: 'import-allowed', file: LIB, from: "if (/@import/i.test(text))", to: "if (/@import /.test(text))" },
  { id: 'escape-allowed', file: LIB, from: "if (text.includes('\\\\'))", to: 'if (false)' },
  { id: 'foreign-url-allowed', file: LIB, from: 'if (!m || !/\\.(woff2|woff)$/.test(m[1]) || ', to: 'if (false && ' },
  { id: 'manifest-flag-lost', file: LIB, from: '...(theme.size ? { theme: true } : {}),', to: '...({}),' },
  { id: 'flag-without-theme', file: LIB, from: '...(theme.size ? { theme: true } : {}),', to: '...({ theme: theme.size > 0 }),' },
  { id: 'comments-not-skipped', file: LIB, from: "if (ch === '/' && text[i + 1] === '*') {", to: "if (false) {" },
  { id: 'string-rule-off', file: LIB, from: "if (!/[\"']/.test(d.value) || ", to: "if (true || " },
  { id: 'selector-read-as-declaration', file: LIB, from: "if (end === '{') {", to: "if (false) {" },
  { id: 'letters-check-off', file: LIB, from: "if (d.prop === prop && !BAD_VALUE[prop][0].test(d.value))", to: "if (false)" },
  { id: 'text-transform-capitalize-allowed', file: LIB, from: "'text-transform': [/^none$/i,", to: "'text-transform': [/^(none|capitalize)$/i," },
  { id: 'content-string-allowed', file: LIB, from: "content: [/^(none|normal|\"\"|'')$/i,", to: "content: [/^(none|normal|\"[^\"]*\"|'')$/i," },
  { id: 'quotes-string-allowed', file: LIB, from: "quotes: [/^(none|auto)$/i,", to: "quotes: [/^(none|auto|inherit)$/i," },
  { id: 'bidi-override-allowed', file: LIB, from: "'unicode-bidi': [/^(?!.*override)/i,", to: "'unicode-bidi': [/^/i," },
  { id: 'counter-style-allowed', file: LIB, from: "if (preludes.some(", to: "if (false && preludes.some(" },
  { id: 'font-var-read-anywhere', file: LIB, from: "if (!fontOnly && /var\\(\\s*--font/i.test(d.value))", to: "if (false)" },
  { id: 'font-prefix-loose', file: LIB, from: "/^--font-/.test(d.prop)", to: "/^--font/.test(d.prop)" },
];
