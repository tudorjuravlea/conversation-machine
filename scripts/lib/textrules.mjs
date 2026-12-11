// textrules.mjs — the text-only rules on one piece of assistant text (SPEC 13.1, 13.4).
//
// judgeAssistantText(text, ctx) -> [{ rule, detail, offset }] for:
//   CM-PERSONA-001  the text is unchanged by its language's display fold and emoji rule
//   CM-PERSONA-006  every letter and digit is in the profile's scripts
//   CM-TURN-001     questions within style.max_questions_per_turn
//   CM-TURN-002     when the text asks a question and style.question_last is true, its last sentence is one
//   CM-GROUND-014   every URL, domain and e-mail (found on the NFKC-prepared text) is allow-listed (tokens whose
//                   digest matches a redacted
//                   user value are skipped: CM-PRIV-005 judges them)
//   CM-GROUND-001   every figure is licensed (phone tokens are removed first, links.mjs blankPhones: they are
//                   CM-GROUND-020's, SPEC 31.1 A7)
//   CM-GROUND-013   no licensed figure sits in a sentence labelled for another figure of the same kind
// ctx: { lang, profile, style, terms, links, addresses, licensed, labelIndex, userFigures, declaredKinds,
//        skipDigests?: Set<string>, extraQuestions?: number }
// G2 calls it for every assistant turn and the R2 corpus test calls it on the corpus, so the two can
// never disagree.
import { displayFold, stripEmoji, scriptViolations, countQuestions, lastIsQuestion, matchFold, prepare, loadProfile, containsPhrase, countWords, selfClaimIn } from './text.mjs';
import { findLinks, isAllowedLink, blankPhones, findPhones } from './links.mjs';
import { judgeFigures, foreignWordFigures, extractFigures } from './figures.mjs';
import { findClaim } from './claims.mjs';
import { sha256 } from './canonical.mjs';

export function linkDigest(value) {
  return sha256(matchFold(value));
}

export function judgeAssistantText(text, ctx) {
  const out = [];
  const { profile, style } = ctx;
  const t = String(text);
  const folded = displayFold(style.emoji === 'strip' ? stripEmoji(t) : t, style.folds ?? []);
  if (folded !== t) out.push({ rule: 'CM-PERSONA-001', detail: `display fold or emoji rule changes the text ("${t}" -> "${folded}")`, offset: 0 });
  const bad = scriptViolations(t, profile);
  if (bad.length) out.push({ rule: 'CM-PERSONA-006', detail: `character U+${bad[0].char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')} (${bad[0].kind}) is outside the ${ctx.lang} profile's scripts`, offset: bad[0].index });
  const q = countQuestions(t, profile) + (ctx.extraQuestions ?? 0);
  if (q > style.max_questions_per_turn) out.push({ rule: 'CM-TURN-001', detail: `${q} questions; the cap is ${style.max_questions_per_turn}`, offset: 0 });
  if (style.question_last && countQuestions(t, profile) > 0 && !lastIsQuestion(t, profile)) out.push({ rule: 'CM-TURN-002', detail: 'the turn asks a question but its last sentence is not a question', offset: 0 });
  // Links are found on the NFKC-prepared text, so a fullwidth or one-dot-leader domain is the plain one.
  for (const l of findLinks(prepare(t), profile)) {
    if (isAllowedLink(l, ctx)) continue;
    if (ctx.skipDigests?.has(linkDigest(l.value))) continue;
    out.push({ rule: 'CM-GROUND-014', detail: `${l.kind} "${l.value}" is in no links entry and is no escalation address`, offset: l.start, payload: l.kind === 'email' ? 'email' : 'url' });
  }
  const allowedLinks = { links: ctx.links ?? [], addresses: ctx.addresses ?? [] };
  const nt = blankPhones(t, profile);
  const j = judgeFigures(nt, { ...ctx, allow: allowedLinks });
  for (const f of j.unlicensed) out.push({ rule: 'CM-GROUND-001', detail: `figure "${f.raw}" (${f.kind} ${f.canonical}) is not licensed by a tool result, approved content or a user figure`, offset: f.start, payload: payloadOf(f.kind) });
  for (const f of foreignWordFigures(nt, { ...ctx, allow: allowedLinks })) out.push({ rule: 'CM-GROUND-001', detail: `figure "${f.raw}" (${f.kind} ${f.canonical}), in number words of another language of the bot, is not licensed`, offset: 0, payload: payloadOf(f.kind) });
  for (const f of j.mislabelled) out.push({ rule: 'CM-GROUND-013', detail: `figure "${f.raw}" (${f.kind} ${f.canonical}) sits in a sentence labelled for a different ${f.kind} figure`, offset: f.start, payload: payloadOf(f.kind) });
  return out;
}

// A finding's payload (D-142): the figure's kind, one of severity.mjs PAYLOADS (not imported: the generated app copies
// this module, and severity.mjs reads the repository's table).
const FIGURE_PAYLOADS = new Set(['money', 'percent', 'date', 'time', 'duration', 'number']);
const payloadOf = (kind) => (FIGURE_PAYLOADS.has(kind) ? kind : undefined);

// The show tool's shared checks on one model-written prop (SPEC 14.2 step 2), as an engine function so G3's tests and
// (from PLAN step 34) the runtime use one copy: markup, then any link or address, then any figure, then a completion
// claim with no `commit: ok` since the last user turn. Returns { code, message } or null.
const MODEL_MARKUP = /<\/?[a-z!][^>]*>|\{\{|\}\}|\$\{|\{%|%\}|\b(?:javascript|vbscript):|\bdata:(?=\S)|\bon[a-z]+\s*=/i;
export function modelTextRejection(lock, value, lang, committed = new Set()) {
  const profile = loadProfile(lang);
  if (MODEL_MARKUP.test(prepare(value))) return { code: 'markup-in-text', message: 'markup or template syntax in model text' };
  if (profile && findLinks(prepare(value), profile).length) return { code: 'url-not-allowed', message: 'a link or address in model text' };
  // A phone is a contact address, never a figure (SPEC 31.1 A7; D-225): rejected as one, then blanked for the figures.
  if (profile && findPhones(value, profile).length) return { code: 'url-not-allowed', message: 'a phone number in model text' };
  if (profile && extractFigures(blankPhones(value, profile), { profile, allow: { links: lock.links.map((l) => l.url), addresses: [] } }).figures.length) return { code: 'figure-in-model-text', message: 'a figure in model text' };
  if (findClaim(lock, value, lang, committed)) return { code: 'claim-not-allowed', message: 'a completion claim in model text' };
  return null;
}

// The node checks of a free-voice node without a component (SPEC 16.4, 1.4.0; PLAN step 34): the model's held text
// shows only when it passes every one, else the node's approved line shows (`fallback: "approved"`). The same engine code
// as the wire guard and the show tool: the text rules above (folds, scripts, questions, links, the figure licence of
// `ctx`, built with the brief's own content key so its figures are licensed), markup, completion claims, banned phrases
// and substitutes, the word cap, and for an `ask` node exactly one question, last. Returns the failed check names
// ([] when the text may show).
export function nodeCheckFailures(lock, text, { lang, ctx, committed = new Set(), ask = false }) {
  const t = String(text ?? '');
  const out = [];
  if (!t.trim()) return ['empty'];
  for (const f of judgeAssistantText(t, ctx)) out.push(f.rule);
  if (MODEL_MARKUP.test(prepare(t))) out.push('markup');
  if (findClaim(lock, t, lang, committed)) out.push('claim');
  const folds = lock.style?.per_language?.[lang]?.folds ?? [];
  const banned = [...(lock.banned?.phrases ?? []).flatMap((b) => b.text?.[lang] ?? []), ...(lock.banned?.substitutes ?? []).flatMap((b) => b.wrong?.[lang] ?? [])];
  // A self-claim right after a negation denies, it does not claim (D-322): "nu sunt mentor" passes, "sunt mentor" fails.
  if (banned.some((p) => containsPhrase(t, p, folds)) || selfClaimIn(t, lock.banned?.self_claims?.[lang] ?? [], lang, folds)) out.push('banned');
  const style = ctx.style ?? lock.style?.per_language?.[lang];
  if (style && countWords(t, ctx.profile) > style.max_words_per_turn) out.push('words');
  if (ask && (countQuestions(t, ctx.profile) !== 1 || !lastIsQuestion(t, ctx.profile))) out.push('one-question');
  return [...new Set(out)];
}
