// Anonymous feedback (PLAN step 34; SPEC 16.9, owner decisions C-47, C-48 in D-062): the feedback card quotes the
// stored text and offers three choices; "Yes, anonymously" commits with DataAdapter.commit receiving only intent,
// language, date and the redacted text (no session id, token, instance id or time), a commit event `anonymous: true`
// and no record; "Yes, with my name" attaches only the name typed on the card; a typed "yes" never sends and the card
// is offered again; the feedback text never reaches the model.
import { describe, it, expect } from 'vitest';
import { appBot } from '@/lib/app-bot';
import { runScenario, type Exchange } from '../replay/runner';
import { scenario } from '../support/scenario';
import seed from '@generated/seed.json';

const lock = appBot.lock;
const lang = lock.meta.defaultLanguage as string;
const intent = lock.intents.find((i: { kind: string }) => i.kind === 'anonymous_feedback');
const commitment = lock.commitments.find((c: { anonymous?: boolean }) => c.anonymous);
const card = commitment && lock.components.find((c: { id: string }) => c.id === commitment.component);
const ask = intent?.recogniser.corpus.must_match[lang][0] as string;
const FEEDBACK = 'The heating in the wood room is broken, write to me at sam@example.org.';
type Turn = { index: number; role: string; kind?: string; text?: string; anonymous?: boolean; record?: Record<string, unknown>; payload?: Record<string, unknown>; redacted?: { field: string; placeholder: string }[]; components?: { component: string; props: Record<string, unknown>; actions: { id: string }[] }[]; contentKeys?: string[]; route?: string };
const act = (kind: 'anon' | 'named' | 'drop') => card.actions.find((a: { kind: string; payload_schema: { properties?: Record<string, unknown> } }) => (kind === 'drop' ? a.kind === 'dismiss' : a.kind === 'commit' && (kind === 'named') === Boolean(a.payload_schema.properties?.name))).id as string;
const flow = (extra: Exchange[]): Exchange[] => [
  { user: ask, model: [] },
  { user: FEEDBACK, model: [] },
  ...extra,
];

describe.skipIf(!intent || !commitment)('anonymous feedback', () => {
  it('the anonymous choice: the card quotes the stored text, the adapter gets only intent, language, date and text', async () => {
    const rec = await runScenario({ bot: appBot, seed: seed as never, scenario: scenario('an-1', flow([{ gesture: { component: card.id, action: act('anon'), payload: {} }, model: [] }]), { language: lang }) });
    const t = rec.transcript as { id: string; turns: Turn[] };
    const shown = t.turns.flatMap((x) => x.components ?? []).find((p) => p.component === card.id)!;
    const stored = t.turns.filter((x) => x.role === 'user')[1].text!;
    expect(stored).toContain('[email#1]');
    expect(shown.props.quote).toBe(stored);
    expect(rec.adapterCommits.length).toBe(1);
    const args = rec.adapterCommits[0].args as Record<string, unknown>;
    expect(Object.keys(args).sort()).toEqual(['date', 'intent', 'language', 'text']);
    expect(args).toMatchObject({ intent: commitment.adapter.intent, language: lang, text: stored });
    expect(args.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const s = JSON.stringify(args);
    expect(s).not.toContain('replay-an-1');
    expect(s).not.toContain('sam@example.org');
    for (const g of t.turns.filter((x) => x.kind === 'gesture')) expect(s).not.toContain(String((g as { tokenHash?: string }).tokenHash));
    for (const p of t.turns.flatMap((x) => x.components ?? [])) expect(s).not.toContain(`"${(p as { instanceId?: string }).instanceId}"`);
    const commit = t.turns.find((x) => x.kind === 'commit')!;
    expect(commit.anonymous).toBe(true);
    expect(commit.record).toBeUndefined();
    expect(t.turns.at(-1)).toMatchObject({ role: 'assistant', route: 'canned', contentKeys: [commitment.success_ref] });
    // The feedback text never reached a model (no model call was made at all on this path).
    expect(rec.modelCalls.map((c) => c.prompt).join('')).not.toContain('heating');
  });

  it('the named choice attaches only the name typed on the card', async () => {
    const rec = await runScenario({ bot: appBot, seed: seed as never, scenario: scenario('an-2', flow([{ gesture: { component: card.id, action: act('named'), payload: { name: 'Sam' } }, model: [] }]), { language: lang }) });
    const t = rec.transcript as { turns: Turn[] };
    const g = t.turns.find((x) => x.kind === 'gesture')!;
    const commit = t.turns.find((x) => x.kind === 'commit')!;
    expect(commit.anonymous).toBe(false);
    expect(commit.record).toEqual({ name: g.payload!.name });
    expect(g.redacted?.[0].placeholder).toBe(g.payload!.name);
    expect(JSON.stringify(t)).not.toContain('"Sam"');
    expect(rec.adapterCommits[0].args).toMatchObject({ name: 'Sam' });
  });

  it('a typed "yes" sends nothing and offers the card again; "Don\'t send" drops it', async () => {
    const rec = await runScenario({ bot: appBot, seed: seed as never, scenario: scenario('an-3', flow([{ user: 'yes', model: [] }, { gesture: { component: card.id, action: act('drop'), payload: {} }, model: [] }]), { language: lang }) });
    const t = rec.transcript as { turns: Turn[] };
    const yes = t.turns.findIndex((x) => x.role === 'user' && x.text === 'yes');
    expect(t.turns[yes + 1].components!.some((p) => p.component === card.id)).toBe(true);
    expect(t.turns.some((x) => x.kind === 'commit')).toBe(false);
    expect(rec.adapterCommits).toEqual([]);
  });

  it('"<phrase>: <text>" in the first message is taken as the feedback (SPEC-ERRATA E-023)', async () => {
    const phrase = intent.recogniser.phrases[lang][0];
    const rec = await runScenario({ bot: appBot, seed: seed as never, scenario: scenario('an-4', [{ user: `${phrase[0].toUpperCase()}${phrase.slice(1)}: the lathe guard is loose.`, model: [] }], { language: lang }) });
    const t = rec.transcript as { turns: Turn[] };
    const shown = t.turns.flatMap((x) => x.components ?? []).find((p) => p.component === card.id)!;
    expect(shown.props.quote).toBe('the lathe guard is loose.');
  });
});
