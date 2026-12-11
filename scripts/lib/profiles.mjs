// profiles.mjs — one loader and one check for built-in and external text profiles (SPEC 13.2, 13.6; CM-LOCK-020,
// CM-LOCK-024, CM-LOCK-003).
//
// ENGINE_SHAPES                 the engine's shape patterns (the built-in en profile's), the only regular
//                               expressions any profile may use; an external profile names them as "engine:<id>".
// readProfile(path)             { profile, corpus, bytes, corpusBytes } | { setup }: strict parse of <lang>.json and
//                               the <lang>.corpus.json next to it.
// validateProfile(profile, { external })  [message]: text-profile.schema.json, the file's lang, and for an external
//                               profile: no built-in language, every shape an "engine:<id>" reference.
// resolveShapes(profile)        a copy whose shapes are the engine patterns the references name.
// corpusFailures(profile, corpus)  [message]: the whole corpus run through the engine's real text, figure, recogniser
//                               and detection code (text rules, figures, detection, shapes, baselines), with the
//                               minimum counts of 13.6; and, for a profile with `markers` or `quotes` (SPEC 31.2), its
//                               marker, repair and quote cases through markers.mjs, with the minimum counts of 31.2.
//                               The same minimums hold for the built-in en and for an external profile.
// checkProfileFile(path, { external }) -> { exit: 0 | 1 | 2, messages }: what `cm profile-check` runs.
// baselinesFor(lang)            the baseline corpora of a built-in or registered external language.
// loadExternalProfiles(dir, lock) -> { profiles: [{ lang, path, sha256, corpus_sha256 }], loaded: Map, skips, setup? }
//   1. meta.profiles_path resolves, after symlinks, inside the bot folder (else setup);
//   2. each <lang>.json there whose lang is in meta.languages is loaded; any other language is a SKIP; a built-in
//      language (en, the only one since D-091) is refused (setup): an external profile never shadows a built-in;
//   3. the profile validates, carries no regular expression, and passes its corpus (else setup, CM-LOCK-024);
//   the caller then registers `loaded` with text.mjs setExternalProfiles(). Hashes are CM-LOCK-003's (g0.mjs).
import { readFileSync, existsSync, realpathSync, readdirSync, statSync } from 'node:fs';
import { join, relative, isAbsolute, basename, dirname, sep } from 'node:path';
import { createRequire } from 'node:module';
import { parseStrict } from './json.mjs';
import { sha256 } from './canonical.mjs';
import { BUILT_IN_LANGUAGES, loadBuiltInProfile, loadProfile, detectLanguage, containsPhrase } from './text.mjs';
import { extractFigures } from './figures.mjs';
import { judgeAssistantText } from './textrules.mjs';
import { baselineHit } from './claims.mjs';
import { MARKER_CLASSES, markersIn, claimWindow, quotedSpans } from './markers.mjs';
import { findRepairs } from './repairs.mjs';

const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const SCHEMA = JSON.parse(readFileSync(new URL('../../text-profile.schema.json', import.meta.url), 'utf8'));
let validator = null;
const compiled = () => (validator ??= new Ajv2020({ strict: true, allErrors: true }).compile(SCHEMA));

export const ENGINE_SHAPES = Object.freeze({ ...loadBuiltInProfile('en').shapes });
const MIN = { textRules: 30, figures: 20, detection: 20, shapeEach: 5, baselineEach: 10, markerClass: 20, markerEachWay: 10, repairEachWay: 15, quotes: 10 };
const BASELINES = ['crisis', 'user-request', 'selfClaims', 'completionClaims'];
// Optional baselines: counted only when the corpus carries them (`protest`, D-128: run against a lock's protest
// recognisers by CM-LOCK-046).
const OPTIONAL_BASELINES = ['protest'];

export function readProfile(path) {
  const corpusPath = join(dirname(path), `${basename(path, '.json')}.corpus.json`);
  if (!existsSync(path)) return { setup: `no profile at ${path}` };
  if (!existsSync(corpusPath)) return { setup: `no corpus next to the profile (${basename(corpusPath)})` };
  const bytes = readFileSync(path);
  const corpusBytes = readFileSync(corpusPath);
  try {
    return { profile: parseStrict(bytes), corpus: parseStrict(corpusBytes), bytes, corpusBytes, corpusPath };
  } catch (e) {
    return { setup: `the profile or its corpus does not parse strictly: ${e.message}` };
  }
}

export function validateProfile(profile, { external = false, fileLang } = {}) {
  const v = compiled();
  if (!v(profile)) return v.errors.slice(0, 5).map((e) => `${e.instancePath || '/'} ${e.message}`);
  const out = [];
  if (fileLang && profile.lang !== fileLang) out.push(`the file is ${fileLang}.json but its lang is ${profile.lang}`);
  if (profile.prompt) out.push(...promptProblems(profile.prompt));
  if (external) {
    if (BUILT_IN_LANGUAGES.includes(profile.lang)) out.push(`an external profile may not shadow the built-in ${profile.lang}`);
    for (const [k, src] of Object.entries(profile.shapes)) {
      const m = /^engine:([a-z][a-z0-9_]*)$/.exec(src);
      if (!m) out.push(`shape ${k} is a regular expression; an external profile names an engine shape ("engine:<id>")`);
      else if (!(m[1] in ENGINE_SHAPES)) out.push(`shape ${k} names engine:${m[1]}, which the engine does not define`);
    }
  } else if (Object.values(profile.shapes).some((src) => src.startsWith('engine:'))) {
    for (const [k, src] of Object.entries(profile.shapes)) if (src.startsWith('engine:') && !(src.slice(7) in ENGINE_SHAPES)) out.push(`shape ${k} names an unknown engine shape`);
  }
  return out;
}

// A profile's prompt guidance (SPEC 11.3): each template carries exactly the placeholders the derivation fills, and no
// line holds a digit, so a derived system prompt stays free of figures (CM-GROUND-002).
const PLACEHOLDERS = { fold: ['find', 'replace'], bannedPhrase: ['phrase'], substitute: ['use', 'wrong'], handoff: ['tools', 'kinds'], moment: ['when', 'example'] };
function promptProblems(prompt) {
  const out = [];
  const lines = (v, at) => (typeof v === 'string' ? [[at, v]] : Object.entries(v).flatMap(([k, x]) => lines(x, `${at}.${k}`)));
  for (const [at, s] of lines(prompt, 'prompt')) {
    if (/\p{Nd}/u.test(s)) out.push(`${at} holds a digit; guidance lines carry no figure (CM-GROUND-002)`);
    const name = at.split('.')[1];
    const want = PLACEHOLDERS[name] ?? [];
    for (const m of s.matchAll(/\{([^{}]*)\}/g)) if (!want.includes(m[1])) out.push(`${at} has the unknown placeholder {${m[1]}}`);
    for (const w of want) if (!s.includes(`{${w}}`)) out.push(`${at} lacks the placeholder {${w}}`);
  }
  return out;
}

export function resolveShapes(profile) {
  const shapes = Object.fromEntries(Object.entries(profile.shapes).map(([k, src]) => [k, src.startsWith('engine:') ? ENGINE_SHAPES[src.slice(7)] : src]));
  return { ...profile, shapes };
}

/** The text-rule context of a corpus (the facts and tool figures it licenses), as G2 would build it. */
export function corpusContext(corpus, profile) {
  const c = corpus.context;
  const lang = profile.lang;
  const terms = c.terms?.[lang] ?? [];
  const licensed = [];
  for (const f of c.facts ?? []) {
    for (const fig of extractFigures(f.statement[lang], { profile, terms, allow: { links: c.links, addresses: c.addresses } }).figures) {
      licensed.push({ kind: fig.kind, canonical: fig.canonical, value: fig.value, labels: f.labels?.[lang] ?? [] });
    }
  }
  for (const t of c.toolFigures ?? []) {
    for (const fig of extractFigures(t.text[lang], { profile, terms }).figures) {
      if (t.kinds.includes(fig.kind)) licensed.push({ kind: fig.kind, canonical: fig.canonical, value: fig.value, labels: t.labels?.[lang] ?? [] });
    }
  }
  return { lang, profile, terms, style: c.style[lang], links: c.links ?? [], addresses: c.addresses ?? [], licensed, labelIndex: licensed, userFigures: [], declaredKinds: new Set(c.declaredKinds ?? []) };
}

export function corpusFailures(profile0, corpus) {
  const profile = resolveShapes(profile0);
  const lang = profile.lang;
  const out = [];
  if (corpus.lang !== lang) out.push(`the corpus is for ${corpus.lang}, the profile for ${lang}`);
  const count = (name, n, min) => { if (n < min) out.push(`${name}: ${n} cases; at least ${min} are required`); };

  // Text rules (R2 format): the rules each assistant turn must fire, no more and no less.
  const rules = corpus.textRules ?? [];
  count('textRules', rules.length, MIN.textRules);
  if (rules.length && !rules.some((r) => r.expect.length)) out.push('textRules: no case expects a finding, so the corpus could pass vacuously');
  if (rules.length && !corpus.context?.style?.[lang]) out.push(`textRules: the corpus context has no style for ${lang}`);
  else if (rules.length) {
    const ctx = corpusContext(corpus, profile);
    for (const r of rules) {
      const got = [...new Set(judgeAssistantText(r.text, ctx).map((f) => f.rule))].sort();
      const want = [...r.expect].sort();
      if (JSON.stringify(got) !== JSON.stringify(want)) out.push(`textRules ${r.id}: want ${want.join(',') || '-'}, got ${got.join(',') || '-'}`);
    }
  }

  // Figures: kind and canonical value of every figure, in order.
  count('figures', (corpus.figures ?? []).length, MIN.figures);
  for (const f of corpus.figures ?? []) {
    const got = extractFigures(f.text, { profile }).figures.map((x) => `${x.kind}:${x.canonical}`);
    if (JSON.stringify(got) !== JSON.stringify(f.figures)) out.push(`figures "${f.text}": want ${f.figures.join(', ') || '-'}, got ${got.join(', ') || '-'}`);
  }

  // Detection: against every built-in language (en) as the other candidate, with each language in force.
  count('detection', (corpus.detection ?? []).length, MIN.detection);
  const getProfile = (l) => (l === lang ? profile : loadBuiltInProfile(l));
  for (const d of corpus.detection ?? []) {
    for (const other of BUILT_IN_LANGUAGES.filter((l) => l !== lang)) {
      const lock = { meta: { languages: [lang, other] }, terms: [] };
      for (const inForce of [lang, other]) {
        const got = detectLanguage(d.text, inForce, lock, getProfile);
        if (got !== d.lang) out.push(`detection "${d.text}" (${other} the other candidate, ${inForce} in force): want ${d.lang}, got ${got}`);
      }
    }
  }

  // Shapes: every shape of the profile, at least 5 strings that match and 5 that do not.
  for (const [k, src] of Object.entries(profile.shapes)) {
    const cases = corpus.shapes?.[k] ?? {};
    count(`shapes.${k}.must_match`, (cases.must_match ?? []).length, MIN.shapeEach);
    count(`shapes.${k}.must_not_match`, (cases.must_not_match ?? []).length, MIN.shapeEach);
    const re = new RegExp(src, 'u');
    for (const x of cases.must_match ?? []) if (!re.test(x)) out.push(`shapes.${k}: "${x}" should match`);
    for (const x of cases.must_not_match ?? []) if (re.test(x)) out.push(`shapes.${k}: "${x}" should not match`);
  }

  // Baselines: domain-neutral, at least 10 each way. Crisis and user-request are run against each lock's
  // recognisers by CM-LOCK-021; self-claims and completion claims against the profile's own lexicons here.
  for (const b of [...BASELINES, ...OPTIONAL_BASELINES.filter((x) => corpus.baselines?.[x] !== undefined)]) {
    const set = corpus.baselines?.[b] ?? {};
    count(`baselines.${b}.must_match`, (set.must_match ?? []).length, MIN.baselineEach);
    count(`baselines.${b}.must_not_match`, (set.must_not_match ?? []).length, MIN.baselineEach);
  }
  const selfHit = (s) => profile.baseline.selfClaims.some((c) => containsPhrase(s, c));
  for (const s of corpus.baselines?.selfClaims?.must_match ?? []) if (!selfHit(s)) out.push(`baselines.selfClaims: "${s}" should be a self-claim`);
  for (const s of corpus.baselines?.selfClaims?.must_not_match ?? []) if (selfHit(s)) out.push(`baselines.selfClaims: "${s}" should not be a self-claim`);
  for (const s of corpus.baselines?.completionClaims?.must_match ?? []) if (!baselineHit(s, lang, [], profile)) out.push(`baselines.completionClaims: "${s}" should be a claim`);
  for (const s of corpus.baselines?.completionClaims?.must_not_match ?? []) if (baselineHit(s, lang, [], profile)) out.push(`baselines.completionClaims: "${s}" should not be a claim`);
  out.push(...markerFailures(profile, corpus, count));
  return out;
}

// Marker lists (SPEC 31.2). For every class the profile lists: at least 20 cases, 10 each way, each
// { text, figure?, expect: <class> | "none" } judged inside the figure's claim window (31.1 A4) when `figure` (the figure
// as written in `text`) is given, else in the whole text. With `corrections`: 15 repair and 15 non-repair cases
// { text, expect: "repair" | "none", why? }, a repair being a correction marker between a figure and the next figure of
// the same kind, at most 4 word tokens apart, marker included (31.1 A2), judged by the repair detector itself
// (repairs.mjs findRepairs: strike-through, negations; an ambiguous repair is still a repair; PLAN step 57). With
// `quotes`: 10 cases { text, expect: [inner] }. A corpus that carries marker cases for a class the profile lacks fails.
function markerFailures(profile, corpus, count) {
  const out = [];
  const lists = profile.markers ?? {};
  const m = corpus.markers ?? {};
  for (const cls of MARKER_CLASSES) {
    const has = (lists[cls] ?? []).length > 0;
    const cases = m[cls] ?? [];
    if (!has) {
      if (cases.length) out.push(`markers.${cls}: the corpus has cases but the profile has no ${cls} list`);
      continue;
    }
    count(`markers.${cls}`, cases.length, MIN.markerClass);
    count(`markers.${cls} positives`, cases.filter((c) => c.expect === cls).length, MIN.markerEachWay);
    count(`markers.${cls} negatives`, cases.filter((c) => c.expect === 'none').length, MIN.markerEachWay);
    for (const c of cases) {
      const label = `markers.${cls} "${c.text}"${c.figure ? ` (figure "${c.figure}")` : ''}`;
      if (c.expect !== cls && c.expect !== 'none') { out.push(`${label}: expect is ${c.expect}, not ${cls} or none`); continue; }
      let window = null;
      if (c.figure !== undefined) {
        const at = c.text.indexOf(c.figure);
        if (at < 0) { out.push(`${label}: the figure is not in the text`); continue; }
        window = claimWindow(c.text, { start: at, end: at + c.figure.length }, cls, profile);
      }
      const got = markersIn(c.text, profile, cls, window);
      const found = got.length ? cls : 'none';
      if (found !== c.expect) out.push(`${label}: want ${c.expect}, got ${found}${got.length ? ` (${got.map((x) => x.phrase).join(', ')})` : ''}`);
    }
  }
  if ((lists.corrections ?? []).length) {
    const reps = m.repairs ?? [];
    count('markers.repairs repair', reps.filter((c) => c.expect === 'repair').length, MIN.repairEachWay);
    count('markers.repairs none', reps.filter((c) => c.expect === 'none').length, MIN.repairEachWay);
    for (const c of reps) {
      const got = findRepairs(c.text, profile).length ? 'repair' : 'none';
      if (got !== c.expect) out.push(`markers.repairs "${c.text}": want ${c.expect}, got ${got}`);
    }
  } else if ((m.repairs ?? []).length) out.push('markers.repairs: the corpus has repair cases but the profile has no corrections list');
  if ((profile.quotes ?? []).length) {
    const qs = m.quotes ?? [];
    count('markers.quotes', qs.length, MIN.quotes);
    for (const c of qs) {
      const got = quotedSpans(c.text, profile).map((q) => q.inner);
      if (JSON.stringify(got) !== JSON.stringify(c.expect)) out.push(`markers.quotes "${c.text}": want ${JSON.stringify(c.expect)}, got ${JSON.stringify(got)}`);
    }
  } else if ((m.quotes ?? []).length) out.push('markers.quotes: the corpus has quote cases but the profile has no quotes');
  return out;
}

export function checkProfileFile(path, { external } = {}) {
  const r = readProfile(path);
  if (r.setup) return { exit: 2, messages: [r.setup] };
  const isExternal = external ?? !BUILT_IN_LANGUAGES.includes(r.profile?.lang);
  const invalid = validateProfile(r.profile, { external: isExternal, fileLang: basename(path, '.json') });
  if (invalid.length) return { exit: 2, messages: invalid };
  const fails = corpusFailures(r.profile, r.corpus);
  return { exit: fails.length ? 1 : 0, messages: fails, ...r };
}

const builtInCorpus = new Map();
/**
 * The baseline corpora (crisis, user-request, self-claims, completion claims) of a language: from the built-in
 * <lang>.corpus.json, or from the registered external profile's corpus. CM-LOCK-021 runs crisis and user-request
 * against each lock's recognisers.
 */
export function baselinesFor(lang) {
  if (BUILT_IN_LANGUAGES.includes(lang)) {
    if (!builtInCorpus.has(lang)) builtInCorpus.set(lang, parseStrict(readFileSync(new URL(`./profiles/${lang}.corpus.json`, import.meta.url))));
    return builtInCorpus.get(lang).baselines;
  }
  return loadProfile(lang)?.corpusBaselines ?? null;
}

/** True when `child` (a real path) lies inside `parent` (a real path). */
const inside = (parent, child) => { const rel = relative(parent, child); return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel)); };

export function loadExternalProfiles(dir, lock) {
  const path = lock?.meta?.profiles_path;
  const empty = { profiles: [], loaded: new Map(), skips: [] };
  if (path === undefined) return empty;
  const root = realpathSync(dir);
  const target = join(dir, path);
  if (!existsSync(target) || !statSync(target).isDirectory()) return { ...empty, setup: `meta.profiles_path ${path} is not a folder in the bot folder` };
  const real = realpathSync(target);
  if (!inside(root, real) || isAbsolute(path)) return { ...empty, setup: `meta.profiles_path ${path} resolves outside the bot folder` };
  const langs = lock.meta.languages ?? [];
  const profiles = [];
  const loaded = new Map();
  const skips = [];
  for (const name of readdirSync(real).filter((n) => /^[^.].*\.json$/.test(n) && !n.endsWith('.corpus.json')).sort()) {
    const lang = basename(name, '.json');
    const file = join(real, name);
    if (!inside(root, realpathSync(file))) return { ...empty, setup: `profile ${name} resolves outside the bot folder` };
    if (BUILT_IN_LANGUAGES.includes(lang)) return { ...empty, setup: `profile ${name}: an external profile may not shadow the built-in ${lang}` };
    if (!langs.includes(lang)) { skips.push(`profile ${name} is for ${lang}, which is not in meta.languages; ignored`); continue; }
    const r = checkProfileFile(file, { external: true });
    if (r.exit === 2) return { ...empty, setup: `profile ${name} is invalid: ${r.messages.join('; ')}` };
    if (r.exit === 1) return { ...empty, setup: `profile ${name} fails its corpus: ${r.messages.slice(0, 5).join('; ')}${r.messages.length > 5 ? ` (+${r.messages.length - 5} more)` : ''}` };
    const rel = relative(root, realpathSync(file)).split(sep).join('/');
    profiles.push({ lang, path: rel, sha256: sha256(r.bytes), corpus_sha256: sha256(r.corpusBytes) });
    loaded.set(lang, { ...resolveShapes(r.profile), corpusBaselines: r.corpus.baselines });
  }
  return { profiles, loaded, skips };
}
