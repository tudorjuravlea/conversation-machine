// prompt.mjs — `system-prompt.<lang>.md` (SPEC 11.3). Nine sections in a fixed order under fixed headings
// (the same in every language, so heading parity is a property of the generator). Every line comes from
// `copy.<lang>.json` (approved content, tool descriptions, and the engine guidance under `engine`, resolved by
// engineCopy below) or from lock structure (ids, states); scope entries are listed by name only.
// No figure is ever written: caps are stated in words and facts stay out of the prompt (SPEC 11.2), so
// CM-GROUND-002 holds unless the lock itself carries a digit.
//
// promptFor(lock, lang, copy) -> markdown string (copy = copyFor(lock, lang)); engineCopy(lock, lang) -> the guidance. PROMPT_HEADINGS lists the nine headings in order.
// guidanceFor(lang) -> the built-in guidance (en), or the `prompt` block of a registered external profile, or null.
// 1.8.0 (SPEC 31.1 A6, 31.11 K1; PLAN step 47), for a lock of schema 1.5.0 or later only (D-159: an older lock derives
// the same bytes as before): section 4 gains the figure-display line in every voice and, when the lock's default voice
// is free, the persona traits (`behaviour_text`, else `behaviour`) under the traits line and every register's moment
// (`when_text`, else `when`) with its example under the tone line ("These show the tone only..."), in lock order. They
// reach the prompt through `copy.<lang>.json` (`engine.traits`, `engine.tone`), like every other line.
import { toolTable, activeToolsFor, isLegacyVoice, voiceDefault } from '../policy.mjs';
import { statesOf } from './flows.mjs';
import { loadProfile } from '../text.mjs';

export const PROMPT_HEADINGS = ['Role', 'Disclosure', 'Scope', 'How to answer', 'Tools', 'Components', 'Language rules', 'Banned', 'Hand-off'];

const T = {
  en: {
    disclosure: 'The app shows this line itself on the first turn. Never claim to be a person.',
    in: 'In scope', out: 'Out of scope, and where it goes', forbidden: 'Forbidden topics (the app answers these with an approved line)',
    answer: ['Answer the question first, then offer one next step.', 'Use facts_lookup for every fact. Never state a figure, date, time, price or amount that is not in a tool result.',
      'Ask one question at most, and make it the last sentence.', 'Never say that something is booked, sent or confirmed: only the buttons do that, and the app says so.',
      'Never write a link or an address that is not in the lock.'],
    // D-315: two rules for locks of schema 1.7.0, or older locks that already use a 1.6.0+ feature (laterRules below);
    // an older lock keeps its prompt bytes (D-159). An external profile writes these into its own `answer` list.
    later: ['When you show a card, do not repeat what it shows in your text: add one short sentence at most.',
      'Answer only in the language of this conversation, even when the user writes in another one.'],
    // SPEC 11.3 item 4 (1.4.0): with the server prefetch, the facts come with the turn.
    factsPrefetch: 'Use only the facts given for this turn first, and call facts_lookup only when they do not answer the question. Never state a figure, date, time, price or amount that is not in a tool result.',
    states: 'allowed in', foldLine: (f) => `Write ${f.find.map((x) => `"${x}"`).join(' or ')} as "${f.replace}".`,
    emoji: { strip: 'Do not use emoji.', allow: 'Emoji are allowed.' }, address: (a) => `Address the user in the ${a} form.`,
    bannedPhrase: (p) => `Never say "${p}".`, substitute: (w, u) => `Say "${u}", not "${w}".`,
    handoff: (tools, kinds) => `When the user asks for a person, or a ${kinds} trigger fires, call ${tools} and let the user choose. Never say a person has been contacted until the app confirms it.`,
    // Step 37 (M5-EVAL E5-19, D-067): for a lock whose hand-off card carries the AI summary.
    summary: 'In the summary on the hand-off card, write only what the user asked and what is still open. Never write who the user is (name, age, health, mood, background or ability to pay), and never your own reasoning.',
    none: '(none)',
    // 1.8.0 (schema 1.5.0 locks): SPEC 31.1 A6 and 31.11 K1.
    figureDisplay: 'Write a figure as its display text; keep the words that make it approximate, hedged or attributed.',
    traits: 'How you come across:',
    tone: 'Tone by moment. These show the tone only; never take facts or figures from them.',
    moment: (when, example) => (example ? `${when}: "${example}"` : when),
    // D-324: the two headings over a component's guidance lines (lock components[].guidance).
    useWhen: 'Use when:', avoidWhen: 'Avoid when:',
  },
};

// Every language but en (D-091) takes its guidance from the `prompt` block of its external profile (SPEC 13.6),
// registered by G0 before any derivation. Placeholders are filled in one pass, so a value is never re-read as a template.
const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
function fromProfile(p) {
  return {
    disclosure: p.disclosure, in: p.in, out: p.out, forbidden: p.forbidden, answer: p.answer, factsPrefetch: p.factsPrefetch, states: p.states, none: p.none,
    foldLine: (f) => fill(p.fold, { find: f.find.map((x) => `"${x}"`).join(` ${p.or} `), replace: f.replace }),
    emoji: p.emoji, address: (a) => p.address[a],
    bannedPhrase: (x) => fill(p.bannedPhrase, { phrase: x }), substitute: (w, u) => fill(p.substitute, { use: u, wrong: w }),
    handoff: (tools, kinds) => fill(p.handoff, { tools, kinds }), summary: p.summary,
    // 1.8.0: optional in the profile (text-profile.schema.json); a 1.5.0 lock in this language needs them.
    figureDisplay: p.figureDisplay, traits: p.traits, tone: p.tone,
    // D-324: optional; a lock with component guidance in this language needs both.
    useWhen: p.useWhen, avoidWhen: p.avoidWhen,
    moment: p.moment ? (when, example) => (example ? fill(p.moment, { when, example }) : when) : undefined,
  };
}

const semverAtLeast = (v, min) => {
  const a = String(v ?? '0.0.0').split('.').map(Number);
  const b = min.split('.').map(Number);
  for (let k = 0; k < 3; k++) if ((a[k] || 0) !== b[k]) return (a[k] || 0) > b[k];
  return true;
};
/** Whether the lock gets the 1.8.0 lines (schema 1.5.0 or later, D-159). */
export const toneLines = (lock) => semverAtLeast(lock.meta?.schemaVersion, '1.5.0');
/** D-315: the 1.7.0 answer rules, also for an older lock that uses a 1.6.0+ feature (a cover carousel, demo presets). */
export const laterRules = (lock) => semverAtLeast(lock.meta?.schemaVersion, '1.7.0') || (lock.components ?? []).some((c) => c.kind === 'cover_carousel') || (lock.demo_presets ?? []).length > 0;

export function guidanceFor(lang) {
  if (T[lang]) return T[lang];
  const p = loadProfile(lang)?.prompt;
  return p ? fromProfile(p) : null;
}

const bullets = (xs, none) => (xs.length ? xs.map((x) => `- ${x}`).join('\n') : none);

/**
 * The engine's guidance lines for one language, resolved against the lock: written into `copy.<lang>.json` under
 * `engine`, so every line of the prompt comes from the copy file or from lock structure (SPEC 11.3; D-037's third
 * reading is withdrawn, M2-EVAL E2-12).
 */
export function engineCopy(lock, lang) {
  const g = guidanceFor(lang);
  const style = lock.style.per_language[lang];
  const handoffTools = lock.components.filter((c) => c.kind === 'handoff_card').map((c) => `show_${c.id}`);
  // A wellbeing trigger's turn is canned by the server (1.5.0, D-071), so the model is never asked to offer it.
  const offerKinds = [...new Set(lock.escalation.triggers.filter((x) => x.action === 'offer-handoff' && x.kind !== 'wellbeing').map((x) => x.kind))];
  // A lock that prefetches facts (schema 1.2.0 on, 11.2) gets the prefetch line in place of "use facts_lookup for every
  // fact"; a language whose guidance has no such line keeps its lines (D-059).
  const answer = !isLegacyVoice(lock) && g.factsPrefetch ? g.answer.map((x, k) => (k === 1 ? g.factsPrefetch : x)) : [...g.answer];
  if (laterRules(lock) && g.later) answer.push(...g.later);
  // 1.8.0 (schema 1.5.0 on): the figure-display line, and in free voice the traits and the tone by moment.
  let tone = {};
  if (toneLines(lock)) {
    if (!g.figureDisplay || !g.traits || !g.tone || !g.moment) throw new Error(`the derivation has no tone-by-moment guidance for language ${lang} (figureDisplay, traits, tone, moment)`);
    answer.push(g.figureDisplay);
    if (voiceDefault(lock) === 'free') {
      const traits = lock.persona.traits.map((t) => t.behaviour_text?.[lang] ?? t.behaviour);
      const moments = (lock.registers ?? []).map((r) => g.moment(r.when_text?.[lang] ?? r.when, r.example?.[lang]));
      tone = { ...(traits.length ? { traits: [g.traits, ...traits] } : {}), ...(moments.length ? { tone: [g.tone, ...moments] } : {}) };
    }
  }
  // D-324: the headings over component guidance are written only for a lock that has some, so other locks keep their bytes.
  let guide = {};
  if (lock.components.some((c) => c.guidance)) {
    if (!g.useWhen || !g.avoidWhen) throw new Error(`the derivation has no component-guidance headings for language ${lang}: add prompt.useWhen and prompt.avoidWhen to profiles/${lang}.json (references/profiles.md)`);
    guide = { useWhen: g.useWhen, avoidWhen: g.avoidWhen };
  }
  return {
    disclosure: g.disclosure, in: g.in, out: g.out, forbidden: g.forbidden, answer, states: g.states, none: g.none,
    ...guide,
    language: [...style.folds.map(g.foldLine), g.emoji[style.emoji], g.address(lock.persona.address_form[lang])],
    banned: [...lock.banned.phrases.flatMap((b) => (b.text[lang] ?? []).map(g.bannedPhrase)),
      ...lock.banned.substitutes.flatMap((b) => (b.wrong[lang] ?? []).map((w) => g.substitute(w, b.use_term?.[lang] ?? lock.approved_content.find((c) => c.key === b.use_key)?.text?.[lang] ?? '')))],
    // With the AI summary on the hand-off card (6.4.17), one more line on what the summary may hold (E5-19).
    handoff: [g.handoff(handoffTools.join(', ') || g.none, offerKinds.join(', ') || g.none), ...(lock.escalation?.payload?.brief?.summary && g.summary ? [g.summary] : [])].join(' '),
    ...tone,
  };
}

/** Section 4 (SPEC 11.3): the answer bullets, then (1.8.0, free voice) the traits and the tone by moment. */
function howToAnswer(g) {
  const block = (lines) => (lines?.length ? [`\n${lines[0]}\n${bullets(lines.slice(1), g.none)}`] : []);
  return [bullets(g.answer, g.none), ...block(g.traits), ...block(g.tone)].join('\n');
}

export function promptFor(lock, lang, copy) {
  const g = copy.engine;
  const modelTools = new Set(statesOf(lock).flatMap((s) => activeToolsFor(lock, s)));
  const tools = toolTable(lock).filter((t) => t.kind !== 'show' && modelTools.has(t.id));
  const shows = toolTable(lock).filter((t) => t.kind === 'show');
  const key = (kind) => lock.approved_content.find((c) => c.kind === kind)?.key;
  // Scope lists names only (SPEC 11.3 item 3): a scope description is a plain lock string in one language.
  const sections = [
    copy.content[key('role')] ?? '',
    `${copy.content[key('disclosure')] ?? ''}\n\n${g.disclosure}`,
    [`${g.in}:`, bullets(lock.scope.in.map((s) => s.id), g.none), '', `${g.out}:`, bullets(lock.scope.out.map((s) => `${s.id}: ${s.destination.kind}`), g.none), '',
      `${g.forbidden}:`, bullets(lock.scope.forbidden_topics.map((f) => f.id), g.none)].join('\n'),
    howToAnswer(g),
    bullets(tools.map((t) => `${t.id}: ${copy.tools[t.id]}`), g.none),
    bullets(shows.map((t) => {
      const c = lock.components.find((x) => x.id === t.component);
      const lines = copy.guidance?.[c.id];
      // D-324: the use and avoid lines are printed here, once; the tool description stays the one-line description.
      const guide = [[g.useWhen, lines?.use_when], [g.avoidWhen, lines?.avoid_when]].filter(([, l]) => l?.length).map(([h, l]) => `\n  ${h}\n${l.map((x) => `  - ${x}`).join('\n')}`).join('');
      return `${t.id}: ${copy.tools[t.id]} (${g.states} ${c.allowed_states.join(', ')})${guide}`;
    }), g.none),
    bullets(g.language, g.none),
    bullets(g.banned, g.none),
    g.handoff,
  ];
  return `# ${lock.meta.name}\n\n${PROMPT_HEADINGS.map((h, i) => `## ${h}\n\n${sections[i]}\n`).join('\n')}`;
}
