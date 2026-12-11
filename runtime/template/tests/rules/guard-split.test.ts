// The wire guard agrees with whole-text judgement at every two-way and three-way split of the R2 corpus, for figures,
// links and claims (PLAN step 14; SPEC 16.5). "Whole-text judgement" is the engine's own: judgeAssistantText (figures:
// CM-GROUND-001 and 013; links: CM-GROUND-014) and findClaim (CM-COMMIT-010) on the whole text. The streamed output is
// compared with the guard applied to the whole text, never with its own streaming output.
import { describe, it, expect } from 'vitest';
import { loadProfile } from '@engine/text.mjs';
import { guardText } from '@engine/guard.mjs';
import { judgeAssistantText } from '@engine/textrules.mjs';
import { findClaim } from '@engine/claims.mjs';
import { corpusContext } from '@engine/profiles.mjs';
import { textGuard, foldFor, type GuardEntry } from '@/agent/transforms';
import { fixtureBot, readJson } from '../support/fixture-bot';

const pointers = { figure: 'the amount shown on the card', link: 'the link on our website', claim: "I can't confirm that here" };

function streamed(text: string, cuts: number[], fold: (s: string) => string, profile: unknown, judge: (f: string) => { text: string; guard: GuardEntry[] }) {
  const g = textGuard(fold, profile, judge);
  let out = '';
  let at = 0;
  for (const c of [...cuts, text.length]) { out += g.push(text.slice(at, c)); at = c; }
  out += g.end();
  return { text: out, guard: g.entries };
}

// en is the built-in profile on the makerspace; es is the external profile of the en and es bot
// fixtures/profiles/external-es (PLAN step 41), registered by makeBot from its bundle.
describe.each([['en', 'makerspace', 'scripts/lib/profiles/en.corpus.json'], ['es', 'external-es', 'fixtures/profiles/external-es/profiles/es.corpus.json']] as const)('R2 corpus, %s', (lang, botName, corpusPath) => {
  it('every 2-way and 3-way split streams exactly the whole-text guard, which matches whole-text judgement', async () => {
    const bot = await fixtureBot(botName);
    const corpus = readJson(corpusPath) as { textRules: { id: string; text: string }[] };
    const profile = loadProfile(lang);
    const ctx = corpusContext(corpus, profile);
    const fold = foldFor(bot, lang);
    const claims = bot.lock.commitments.flatMap((c: { claim: { corpus: { must_match: Record<string, string[]>; must_not_match: Record<string, string[]> } } }) => [...c.claim.corpus.must_match[lang], ...c.claim.corpus.must_not_match[lang]]);
    const texts = [...corpus.textRules.map((t) => t.text), ...claims.map((s: string) => `Thanks for waiting. ${s} Anything else?`)];
    const memo = new Map<string, { text: string; guard: GuardEntry[] }>();
    const judge = (f: string) => { if (!memo.has(f)) memo.set(f, guardText(f, { lock: bot.lock, lang, ctx, committed: new Set(), pointers }) as never); return memo.get(f)!; };
    let checked = 0;
    let figureHits = 0, linkHits = 0, claimHits = 0;
    for (const text of texts) {
      const whole = guardText(fold(text), { lock: bot.lock, lang, ctx, committed: new Set(), pointers });
      // Agreement with whole-text judgement.
      const j = judgeAssistantText(fold(text), ctx);
      const claim = findClaim(bot.lock, fold(text), lang, new Set());
      const kinds = (k: string) => whole.guard.filter((e: GuardEntry) => e.kind === k).length;
      if (claim) { expect(kinds('claim'), text).toBeGreaterThan(0); claimHits++; } else expect(kinds('claim'), text).toBe(0);
      if (!claim) {
        expect(kinds('figure'), text).toBe(j.filter((f: { rule: string }) => f.rule === 'CM-GROUND-001' || f.rule === 'CM-GROUND-013').length);
        expect(kinds('link'), text).toBe(j.filter((f: { rule: string }) => f.rule === 'CM-GROUND-014').length);
      }
      figureHits += kinds('figure'); linkHits += kinds('link');
      // The guarded text is clean under the same judgement.
      expect(judgeAssistantText(whole.text, ctx).filter((f: { rule: string }) => /CM-GROUND-0(01|13|14)/.test(f.rule)), whole.text).toEqual([]);
      expect(findClaim(bot.lock, whole.text, lang, new Set()), whole.text).toBeNull();
      // Every split.
      for (let a = 0; a <= text.length; a++) {
        const two = streamed(text, [a], fold, profile, judge);
        expect(two.text, `${text} | split ${a}`).toBe(whole.text);
        expect(two.guard).toEqual(whole.guard);
        checked++;
        for (let b = a; b <= text.length; b++) {
          const three = streamed(text, [a, b], fold, profile, judge);
          if (three.text !== whole.text) expect(three.text, `${text} | split ${a},${b}`).toBe(whole.text);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(10000);
    // The corpus exercises all three kinds, so the test cannot pass vacuously.
    expect(figureHits).toBeGreaterThan(3);
    expect(linkHits).toBeGreaterThan(0);
    expect(claimHits).toBeGreaterThan(2);
  }, 600000);
});
