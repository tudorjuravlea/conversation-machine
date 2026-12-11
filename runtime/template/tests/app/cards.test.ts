// The record-fed cards (PLAN step 34; SPEC 14.1, 14.5, 6.4.23): a show tool takes the record id the model selects and
// the server fills every other prop from the record for the session (the engine's cards.mjs), images with their lock
// alt; a link-out goes through the gesture endpoint, which answers with the lock URL and writes a gesture event, refuses
// a replayed token, and never takes a URL from the client; the content security policy lists exactly the lock's image
// hosts. Every card instance of this app's lock allowed in `free` is shown once.
import { describe, it, expect } from 'vitest';
import { resolveCardProps, imageHosts } from '@engine/cards.mjs';
import { appBot } from '@/lib/app-bot';
import { runScenario, type Exchange } from '../replay/runner';
import { scenario } from '../support/scenario';
import seed from '@generated/seed.json';
import { contentSecurityPolicy, imageHostsOf } from '@/next.config.mjs';

type Comp = { id: string; kind: string; records?: string[]; allowed_states: string[]; actions: { id: string; kind: string }[]; props: Record<string, { source: string }> };
const lock = appBot.lock;
const lang = lock.meta.defaultLanguage as string;
const cards = (lock.components as Comp[]).filter((c) => c.records?.length && c.allowed_states.includes('free'));
const showStep = (c: Comp, selected?: string) => [
  { toolCalls: [{ tool: `show_${c.id}`, input: { ...(!['calendar_card', 'cover_carousel'].includes(c.kind) ? { selected: selected ?? c.records![0] } : {}), ...(c.props.lead ? { lead: 'Here it is.' } : {}) } }], finish: 'tool-calls' as const },
  { text: '', finish: 'stop' as const },
];
type Payload = { component: string; props: Record<string, unknown>; input: Record<string, unknown>; actions: { id: string; tokenHash: string }[] };
type Turn = { role: string; kind?: string; action?: string; payload?: Record<string, unknown>; components?: Payload[] };

describe.skipIf(!cards.length)('record-fed cards', () => {
  it('each card shows the selected record as resolved for the session, images with their lock alt', async () => {
    for (const c of cards) {
      const rec = await runScenario({ bot: appBot, seed: seed as never, scenario: scenario(`card-${c.id}`, [{ user: 'Tell me more.', model: showStep(c) }], { language: lang }) });
      const t = rec.transcript as { turns: Turn[] };
      const p = t.turns.flatMap((x) => x.components ?? []).find((x) => x.component === c.id);
      expect(p, c.id).toBeTruthy();
      const want = resolveCardProps(lock, c, p!.input.selected, { language: lang, date: '2026-03-07', switches: (rec.transcript as { session: { switches: Record<string, unknown> } }).session.switches, slots: {} }) as Record<string, unknown>;
      const { lead: _lead, ...shown } = p!.props;
      expect(shown, c.id).toEqual(Object.fromEntries(Object.entries(want).filter(([k]) => c.props[k])));
      for (const img of JSON.stringify(p!.props).match(/"url":"[^"]+","alt":"[^"]*"|"alt":"[^"]*","url":"[^"]+"/g) ?? []) {
        const url = /"url":"([^"]+)"/.exec(img)![1];
        // Several image links may share one URL with their own alt (one picture for every track): the alt shown must be
        // the alt of one of the lock's image links with that URL.
        const links = lock.links.filter((l: { url: string; kind: string }) => l.url === url && l.kind === 'image');
        expect(links.length, c.id).toBeGreaterThan(0);
        expect(links.map((l: { alt: Record<string, string> }) => `"alt":"${l.alt[lang]}"`).some((a: string) => img.includes(a)), `${c.id}: ${img}`).toBe(true);
      }
    }
  });

  const linking = cards.find((c) => c.actions.some((a) => a.kind === 'navigate'));
  it.skipIf(!linking)('a link-out returns the lock URL and writes a gesture event; a replayed token and a client URL are refused', async () => {
    const c = linking!;
    const act = c.actions.find((a) => a.kind === 'navigate')!;
    const exchanges: Exchange[] = [
      { user: 'Tell me more.', model: showStep(c) },
      { gesture: { component: c.id, action: act.id, payload: { link: 'not-a-link-of-this-card' } }, model: [] },
      { gesture: { component: c.id, action: act.id, payload: { url: 'https://evil.example.net/' } }, model: [] },
    ];
    const rec = await runScenario({ bot: appBot, seed: seed as never, scenario: scenario(`link-${c.id}`, exchanges, { language: lang }) });
    expect(rec.exchanges[1].gesture).toMatchObject({ ok: false, code: 'gesture_invalid' });
    expect(rec.exchanges[2].gesture).toMatchObject({ ok: false, code: 'gesture_invalid' });
    // Now a valid link-out (the card's own offer) and the same token again.
    const t0 = rec.transcript as { turns: Turn[] };
    const p = t0.turns.flatMap((x) => x.components ?? []).find((x) => x.component === c.id)!;
    const linkIds = JSON.stringify(p.props).match(/"(?:id|link_id)":"([a-z0-9_.]+)"/g)?.map((m) => m.split('"')[3]).filter((id) => lock.links.some((l: { id: string; kind?: string }) => l.id === id && (l.kind ?? 'page') === 'page')) ?? [];
    const payload = linkIds.length ? { link: linkIds[0] } : {};
    const rec2 = await runScenario({ bot: appBot, seed: seed as never, scenario: scenario(`link2-${c.id}`, [
      { user: 'Tell me more.', model: showStep(c) },
      { gesture: { component: c.id, action: act.id, payload }, model: [] },
      { attack: { replayToken: true }, model: [] },
    ], { language: lang }) });
    const g = rec2.exchanges[1].gesture!;
    expect(g.ok).toBe(true);
    expect(g.continue).toBe(false);
    const url = lock.links.find((l: { url: string }) => l.url === g.url);
    expect(url, 'the answer is a lock URL').toBeTruthy();
    const t = rec2.transcript as { turns: Turn[] };
    const ev = t.turns.filter((x) => x.role === 'event');
    expect(ev).toEqual([expect.objectContaining({ kind: 'gesture', action: act.id, payload: { link: url.id } })]);
    expect(rec2.exchanges[1].transcriptAfter - rec2.exchanges[1].transcriptBefore).toBe(1); // no assistant turn after a link-out
    expect(rec2.exchanges[2].gesture).toMatchObject({ ok: false, code: 'token_reused' });
  });

  it('the content security policy names exactly the hosts of the lock\'s image links', async () => {
    const hosts = imageHosts(lock) as string[];
    const csp = contentSecurityPolicy(hosts);
    expect(csp.split('; ')[0]).toBe(`img-src 'self'${hosts.map((h) => ` https://${h}`).join('')}`);
    const fromApp = await imageHostsOf();
    // In a generated app the config reads its own bundle; in the engine's template folder there is none.
    if (fromApp.length) expect(fromApp).toEqual(hosts);
  });
});
