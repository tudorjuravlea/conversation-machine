// guard-certainty.test.ts — template only (PLAN step 54; SPEC 31.1 A7, 16.5; D-099): the wire guard's new layers after the
// figure licence. A sentence that would fail CM-GROUND-015 (a dropped or boosted hedge) or 018 (a dropped companion)
// becomes the statement of its first licensing fact, logged `certainty` or `omission`; a phone that would fail
// CM-GROUND-020 becomes the link pointer, logged `phone`, and a licensed phone is never read as figures.
//   - pure: wireGuard on the ground18 fixture bot (fixtures/ground18), at every two- and three-way split of each text,
//     streams exactly what it gives on the whole text (text and entries), and the guarded text is clean under G2;
//   - end to end, on makerspace variants that change only lock data: the guarded transcript is G2- and G3-clean with
//     the group's later rules included, and every step that wrote text carries `text_span` (transcript schema 1.3.0).
import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { loadProfile } from '@engine/text.mjs';
import { licenceContext } from '@engine/licence.mjs';
import { attributionContext } from '@engine/certainty.mjs';
import { textGuard, wireGuard, type GuardEntry } from '@/agent/transforms';
import { fixtureBot, readJson, ENGINE_ROOT } from './support/fixture-bot';
import { runScenario } from './replay/runner';
import { scenario } from './support/scenario';
import type { Bot } from '@/lib/bot';

const { judgeUi } = await import(join(ENGINE_ROOT, 'scripts/lib/g3.mjs'));
const { judgeTranscript } = await import(join(ENGINE_ROOT, 'scripts/lib/g2.mjs'));
const { canonicalHash } = await import(join(ENGINE_ROOT, 'scripts/lib/canonical.mjs'));

type Lock = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type T = { lockHash: string; session: { switches: Record<string, unknown> }; turns: Lock[] };
const pointers = { figure: 'the amount shown on the card', link: 'the link on our website', claim: "I can't confirm that here" };
const ASK = 'Anything else I can help with?';
const LOCK = readJson('fixtures/ground18/base/conversation-lock.json') as Lock;
const fact = (l: Lock, id: string) => l.facts.find((f: Lock) => f.id === id);
const identity = (s: string) => s;

/** The guard of turn 2 of a ground18 transcript, with that turn's tool calls (the model text is judged afresh). */
function guardOf(name: string) {
  const t = readJson(`fixtures/ground18/${name}`) as T;
  const turn = t.turns[2];
  const current = { toolCalls: turn.toolCalls, contentKeys: [], at: turn.at };
  const ctx = licenceContext(LOCK, t.turns.slice(0, 2), 'en', {}, current);
  const actx = attributionContext(LOCK, t.turns.slice(0, 2), 'en', {}, current);
  return { t, judge: (folded: string, before = '') => wireGuard(folded, { lock: LOCK, lang: 'en', ctx, actx, committed: new Set(), pointers, before }) as { text: string; guard: GuardEntry[] } };
}

function streamed(text: string, cuts: number[], judge: (f: string, before?: string) => { text: string; guard: GuardEntry[] }) {
  let said = '';
  const g = textGuard(identity, loadProfile('en'), (f) => { const r = judge(f, said); said += ` ${r.text}`; return r; });
  let out = '';
  let at = 0;
  for (const c of [...cuts, text.length]) { out += g.push(text.slice(at, c)); at = c; }
  out += g.end();
  return { text: out, guard: g.entries };
}

const CASES: [string, string, string][] = [
  ['CM-GROUND-015/transcript.json', `The induction takes 90 minutes. ${ASK}`, `${fact(LOCK, 'fact.induction').statement.en} ${ASK}`],
  ['CM-GROUND-015/transcript.json', `The induction definitely takes about 90 minutes. ${ASK}`, `${fact(LOCK, 'fact.induction').statement.en} ${ASK}`],
  ['CM-GROUND-018/transcript.json', `Members must be at least 16. ${ASK}`, `${fact(LOCK, 'fact.age').statement.en} ${ASK}`],
  ['CM-GROUND-020/transcript.json', `Call the desk on +32 2 555 01 23. ${ASK}`, `Call the desk on ${pointers.link}. ${ASK}`],
  ['good/phone.json', `The desk phone is +32 2 555 01 00. ${ASK}`, `The desk phone is +32 2 555 01 00. ${ASK}`],
  ['good/induction.json', `The induction takes about 90 minutes. ${ASK}`, `The induction takes about 90 minutes. ${ASK}`],
  ['CM-GROUND-015/transcript.json', `Sure. The induction takes 90 minutes, so plan ahead. ${ASK}`, `Sure. ${fact(LOCK, 'fact.induction').statement.en} ${ASK}`],
];

describe('the certainty, omission and phone layers of the wire guard', () => {
  it.each(CASES)('%s: "%s" streams the whole-text guard at every 2- and 3-way split', (name, text, want) => {
    const { t, judge } = guardOf(name);
    const whole = judge(text);
    expect(whole.text).toBe(want);
    for (const e of whole.guard) expect(['certainty', 'omission', 'phone']).toContain(e.kind);
    // The guarded text is clean under G2 (later rules included).
    const x = structuredClone(t);
    x.turns[2].text = whole.text;
    x.turns[2].guard = whole.guard;
    x.turns[2].steps = x.turns[2].steps.map((s: Lock, k: number) => (k === x.turns[2].steps.length - 1 ? { ...s, text_span: [0, whole.text.length] } : { activeTools: s.activeTools, toolChoice: s.toolChoice }));
    const fs = judgeTranscript({ lock: LOCK, lockHash: t.lockHash, file: 't.json', bytes: Buffer.from(JSON.stringify(x)), includeLater: true }).findings.filter((f: { level: string }) => f.level !== 'SKIP');
    expect(fs.map((f: { rule: string; detail: string }) => `${f.rule}: ${f.detail}`)).toEqual([]);
    const memo = new Map<string, { text: string; guard: GuardEntry[] }>();
    const judgeM = (f: string, before = '') => { const k = `${before}\u0000${f}`; if (!memo.has(k)) memo.set(k, judge(f, before)); return memo.get(k)!; };
    for (let a = 0; a <= text.length; a++) {
      const two = streamed(text, [a], judgeM);
      expect(two.text, `split ${a}`).toBe(whole.text);
      expect(two.guard).toEqual(whole.guard);
      for (let b = a; b <= text.length; b += 3) {
        const three = streamed(text, [a, b], judgeM);
        expect(three.text, `split ${a},${b}`).toBe(whole.text);
        expect(three.guard).toEqual(whole.guard);
      }
    }
  });

  it('a licensed phone is never read as figures: no figure pointer replaces its digit groups', () => {
    const { judge } = guardOf('good/phone.json');
    expect(judge(`The desk phone is +32 2 555 01 00. ${ASK}`).guard).toEqual([]);
  });

  it('a companion anchor said earlier in the turn keeps the figure (CM-GROUND-018 reads the whole turn)', () => {
    const { judge } = guardOf('CM-GROUND-018/transcript.json');
    expect(judge('Members must be at least 16.', 'You will need a guardian and a signed form.').guard).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// End to end on makerspace variants.

const seed = JSON.parse(JSON.stringify(readJson('examples/makerspace/scenarios/seed/default.json')));
const P = { class: 'default', decided: '2026-12-01' };

async function variant(edit: (l: Lock) => void): Promise<Bot> {
  const base = await fixtureBot('makerspace');
  const lock: Lock = structuredClone(base.lock);
  edit(lock);
  return { ...base, lock, lockHash: canonicalHash(lock) };
}

const lookupThen = (topic: string, text: string) => [{ toolCalls: [{ tool: 'facts_lookup', input: { topic } }], finish: 'tool-calls' as const }, { text, finish: 'stop' as const }];

async function turnOf(bot: Bot, id: string, user: string, topic: string, text: string) {
  const rec = await runScenario({ bot, seed, scenario: scenario(id, [{ user, model: lookupThen(topic, text) }], { switches: { bookings_open: true } }) });
  const bytes = Buffer.from(JSON.stringify(rec.transcript));
  const r = judgeUi({ lock: bot.lock, lockHash: bot.lockHash, file: `${id}.json`, bytes });
  const errors = [...r.g2, ...r.g3].filter((f: { level: string }) => f.level === 'ERROR').map((f: { rule: string; detail: string }) => `${f.rule}: ${f.detail}`);
  const later = judgeTranscript({ lock: bot.lock, lockHash: bot.lockHash, file: `${id}.json`, bytes, includeLater: true }).findings
    .filter((f: { rule: string; level: string }) => /^CM-GROUND-0(1[5-9]|2[01])$/.test(f.rule) && f.level !== 'SKIP').map((f: { rule: string; detail: string }) => `${f.rule}: ${f.detail}`);
  const turn = (rec.transcript as { turns: Lock[] }).turns.at(-1)!;
  return { turn, errors, later, version: (rec.transcript as { transcriptVersion: string }).transcriptVersion };
}

describe('end to end (makerspace variants)', () => {
  it('the runtime writes transcript schema 1.3.0: every step that wrote text carries text_span; the hours answer is clean, CM-GROUND-021 included', async () => {
    const bot = await fixtureBot('makerspace');
    const text = `We are open Tuesday to Friday from 16:00 to 22:00. ${ASK}`;
    const { turn, errors, later, version } = await turnOf(bot, 'gc-hours', 'When are you open?', 'hours', text);
    expect(version).toBe('1.3.0');
    expect(turn.text).toBe(text);
    expect(turn.steps.map((s: Lock) => s.text_span ?? null)).toEqual([null, [0, text.length]]);
    expect(errors).toEqual([]);
    expect(later).toEqual([]);
  });

  it('a dropped approximator is replaced by the fact\'s statement and logged as certainty', async () => {
    const statement = 'About 6 people join one induction.';
    const bot = await variant((l) => { const f = fact(l, 'fact.induction.size'); f.statement.en = statement; f.certainty = { class: 'approximate', cue: { en: 'about' } }; });
    const { turn, errors, later } = await turnOf(bot, 'gc-size', 'How many people come to an induction?', 'inductions', `At most 6 people join one induction. ${ASK}`);
    expect(turn.text).toBe(`${statement} ${ASK}`);
    expect(turn.guard).toEqual([{ kind: 'certainty', original: 'At most 6 people join one induction.', replacedWith: statement }]);
    expect(errors).toEqual([]);
    expect(later).toEqual([]);
  });

  it('a dropped companion is replaced by the fact\'s statement and logged as omission', async () => {
    const bot = await variant((l) => { fact(l, 'fact.age').companions = [{ id: 'guardian', anchors: { en: ['guardian'] } }]; });
    const { turn, errors, later } = await turnOf(bot, 'gc-age', 'How old do I need to be?', 'joining', `The minimum age is 16. ${ASK}`);
    expect(turn.guard).toEqual([{ kind: 'omission', original: 'The minimum age is 16.', replacedWith: fact(bot.lock, 'fact.age').statement.en }]);
    expect(errors).toEqual([]);
    expect(later).toEqual([]);
  });

  it('an unlicensed phone becomes the link pointer, logged as phone, with no figure entry', async () => {
    const bot = await fixtureBot('makerspace');
    const { turn, errors, later } = await turnOf(bot, 'gc-phone', 'Can I phone you?', 'contact', `Call us on +32 2 555 01 23. ${ASK}`);
    expect(turn.text).toBe(`Call us on the link on our website. ${ASK}`);
    expect(turn.guard).toEqual([{ kind: 'phone', original: '+32 2 555 01 23', replacedWith: 'the link on our website' }]);
    expect(errors).toEqual([]);
    expect(later).toEqual([]);
  });
});
