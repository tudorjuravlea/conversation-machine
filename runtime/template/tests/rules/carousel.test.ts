// cover_carousel and the item ask in the runtime (schema 1.6.0; PLAN step 61, D-307; SPEC 14.1, 14.5). No lock in the
// repository shows a carousel, so this test adds one to a copy of the makerspace fixture bot (two cover records, each
// with an image and a page link) and an item ask to its calendar card, then renders them as the show tool does:
//   - a carousel shows every record when `selected` is left out, the subset in order when given, and refuses an id it
//     does not list;
//   - an item ask carries, client side only, one message per item: its approved label with {item} filled by the title;
//     the transcript payload keeps only id, label and token hash;
//   - the gesture endpoint opens only the link of an item the instance shows, and refuses an item ask (it is the
//     visitor's message, sent through the chat).
import { describe, it, expect, beforeAll } from 'vitest';
import { fixtureBot } from '../support/fixture-bot';
import { renderComponent, type TurnState } from '@/lib/components';
import { handleGesture } from '@/lib/gesture';
import { testDeps, session, SECRETS } from '../app/helpers';
import type { Bot } from '@/lib/bot';

type Lockish = { [k: string]: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
const PO = { class: 'owner', decided: '2026-12-01', interview_ids: ['int-01#q28'] };
const NAV = { id: 'open_link', kind: 'navigate', label_ref: 'label.open', gesture: true, payload_schema: { type: 'object', additionalProperties: false, required: [], properties: { link: { type: 'string', maxLength: 64 } } } };
const ASK = { id: 'ask_item', kind: 'ask', label_ref: 'label.ask_item', gesture: false, payload_schema: { type: 'object', additionalProperties: false, required: [], properties: { item: { type: 'string', maxLength: 64 } } } };
let bot: Bot;

beforeAll(async () => {
  bot = await fixtureBot('makerspace', (l: Lockish) => {
    const label = (key: string, text: string) => ({ key, kind: 'label', text: { en: text }, placement: { where: 'on_demand' }, provenance: PO });
    l.approved_content.push(label('label.previous', 'Previous'), label('label.next', 'Next'), label('label.ask_item', 'Tell me more about {item}'));
    l.records.find((r: Lockish) => r.id === 'cover.open_evening').link = 'link.open_evening';
    l.records.push({ id: 'cover.forum', kind: 'cover', image: 'img.forum', title: { en: 'The members forum' }, description: { en: 'Ask other members anything.' }, link: 'link.forum', provenance: PO });
    l.components.push({ id: 'covers', kind: 'cover_carousel', records: ['cover.open_evening', 'cover.forum'], description: { en: 'What the space offers.' },
      props: { items: { source: 'lock', figure: false }, nav_labels: { source: 'lock', figure: false }, lead: { source: 'model', figure: false, schema: { type: 'string', maxLength: 300 } } },
      allowed_states: ['free'], actions: [NAV, ASK], a11y: { label_ref: 'label.cover', role: 'region' }, caps: { max_items: 12, max_string: 300, max_depth: 4, max_bytes: 16384 }, channels: ['web'], provenance: PO });
    l.components.find((c: Lockish) => c.id === 'events_card').actions.push(ASK);
  });
});

function show(componentId: string, modelInput: Record<string, unknown>) {
  const deps = testDeps({ bot });
  const s = session(deps);
  const turn: TurnState = { index: 1, at: '2026-03-07T10:00:01Z', lang: 'en', state: 'free', calls: [], components: [], parts: new Map(), committed: new Set() };
  return { deps, s, r: renderComponent({ bot, store: s.store, secret: SECRETS.token, turn, componentId, modelInput, toolCall: { id: 'tc-1-1', sdkId: 'k1' } }) };
}

describe('cover_carousel (1.6.0)', () => {
  it('shows every record when selected is left out, the subset in order when given, and refuses an id it does not list', () => {
    const all = show('covers', { lead: 'Here is what we offer.' }).r;
    expect(all.ok).toBe(true);
    if (!all.ok) return;
    expect((all.part.props.items as { id: string }[]).map((x) => x.id)).toEqual(['cover.open_evening', 'cover.forum']);
    expect(all.part.props.nav_labels).toEqual({ previous: 'Previous', next: 'Next' });
    const one = show('covers', { selected: ['cover.forum'], lead: 'This one.' }).r;
    expect(one.ok && (one.part.props.items as { id: string; link_id: string }[])).toEqual([expect.objectContaining({ id: 'cover.forum', link_id: 'link.forum', image: { url: expect.stringMatching(/^https:/), alt: expect.any(String) } })]);
    const bad = show('covers', { selected: ['cover.nope'], lead: 'x' }).r;
    expect(bad).toMatchObject({ ok: false, output: { shown: false, rejected: [{ code: 'binding-unresolved', pointer: '/selected' }] } });
  });

  it('an item ask carries one message per item, client side only; the payload keeps id, label and token hash', () => {
    const { r } = show('covers', { lead: 'Here.' });
    if (!r.ok) throw new Error('not rendered');
    const ask = r.part.actions.find((a) => a.id === 'ask_item')!;
    expect(ask).toMatchObject({ kind: 'ask', gesture: false, label: 'Tell me more about {item}' });
    expect(ask.asks).toEqual({ 'cover.open_evening': 'Tell me more about Open evening', 'cover.forum': 'Tell me more about The members forum' });
    expect(r.part.actions.find((a) => a.id === 'open_link')!.asks).toBeUndefined();
    expect(JSON.stringify(r.payload)).not.toContain('Tell me more about Open evening');
    expect((r.payload.actions as Record<string, unknown>[]).map((a) => Object.keys(a).sort())).toEqual([['id', 'label', 'tokenHash'], ['id', 'label', 'tokenHash']]);
  });

  it('a calendar event row carries the item ask too, filled with the event title', () => {
    const { r } = show('events_card', { lead: 'Coming up.' });
    if (!r.ok) throw new Error('not rendered');
    const asks = r.part.actions.find((a) => a.id === 'ask_item')!.asks!;
    const events = r.part.props.events as { id: string; title: string }[];
    expect(events.length).toBeGreaterThan(0);
    expect(asks).toEqual(Object.fromEntries(events.map((e) => [e.id, `Tell me more about ${e.title}`])));
  });

  it('the gesture endpoint opens only the link of an item shown, and refuses an item ask', async () => {
    const { deps, s, r } = show('covers', { selected: ['cover.forum'], lead: 'This one.' });
    if (!r.ok) throw new Error('not rendered');
    const act = (id: string) => r.part.actions.find((a) => a.id === id)!;
    const gesture = (id: string, payload: Record<string, unknown>) => handleGesture({ deps, request: { sessionId: s.id, token: act(id).token, instanceId: r.part.instanceId, action: id, payload } });
    expect(await gesture('ask_item', { item: 'cover.forum' })).toMatchObject({ ok: false, code: 'gesture_invalid' });
    expect(await gesture('open_link', { link: 'link.open_evening' })).toMatchObject({ ok: false, code: 'gesture_invalid' }); // not shown
    const ok = await gesture('open_link', { link: 'link.forum' });
    expect(ok).toMatchObject({ ok: true, continue: false });
    expect(ok.url).toBe(bot.lock.links.find((l: { id: string }) => l.id === 'link.forum').url);
  });
});
