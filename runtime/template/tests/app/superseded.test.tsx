// D-325 (GI-50, GI-51): a card whose decision moved on has its deciding controls disabled, with a note to the newer card;
// a part still pending when the turn is over draws nothing. useChat is mocked so the chat status and message list can be
// set; everything else is the real Thread.
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { WidgetModel } from '@/components/widgets/types';

const chat = vi.hoisted(() => ({ messages: undefined as unknown[] | undefined, status: 'ready' }));
vi.mock('@ai-sdk/react', () => ({
  useChat: (o: { messages: unknown[] }) => ({ messages: chat.messages ?? o.messages, status: chat.status, error: undefined, sendMessage: () => {}, regenerate: () => {}, clearError: () => {} }),
}));
import { Thread, supersededBy } from '@/components/thread/Thread';
import { phaseOf } from '@/components/widgets/ComponentSlot';

const labels = { title: 'T', input: 'Message', send: 'Send', language: 'Language', you: 'You said', assistant: 'Assistant said', error: 'Something went wrong.', retry: 'Try again' };
const act = (id: string, kind: string, label = id) => ({ id, kind, label, gesture: kind === 'commit', token: 'tok' });
const card = (instanceId: string, component: string, kind: string, props: Record<string, unknown>, actions: ReturnType<typeof act>[]): WidgetModel => (
  { instanceId, component, kind, props, a11y: { label: 'Accessible name', role: 'region' }, actions });
const confirm = (id: string, extra: ReturnType<typeof act>[] = []) => card(id, 'confirm', 'confirm_card', { lead: 'Check the booking.' }, [act('confirm', 'commit', 'Confirm booking'), act('change', 'select', 'Change'), ...extra]);
const msg = (id: string, role: string, parts: unknown[], lang?: string) => ({ id, role, parts, ...(lang ? { metadata: { lang } } : {}) });
const ui = (w: WidgetModel) => ({ type: 'data-ui', data: w });
function render(messages: unknown[], { status = 'ready', superseded, language = 'en' }: { status?: string; superseded?: Record<string, string>; language?: string } = {}) {
  chat.messages = messages; chat.status = status;
  return renderToStaticMarkup(<Thread sessionId="s-12345678" initial={messages[0] as never} languages={['en', 'ro']} language={language} styles={{}} labels={labels} superseded={superseded} />);
}
const buttons = (html: string) => html.match(/<button[^>]*>/g) ?? [];
const split = (html: string, id: string) => { const [a, b] = html.split(`id="w-${id}"`); return [a, b.split('<form')[0]]; };

describe('a card a newer one replaced (D-325, GI-50)', () => {
  it('the older of two confirm cards has every deciding button disabled and keeps its content, with no inert ancestor', () => {
    const html = render([msg('m1', 'assistant', [ui(confirm('c-1-1')), ui(confirm('c-2-1'))])], { superseded: { en: 'A newer version is below.' } });
    const [older, newer] = split(html, 'c-2-1');
    expect(buttons(older)).toHaveLength(2);
    for (const b of buttons(older)) expect(b).toContain('disabled');
    expect(older).toContain('Check the booking.');
    expect(html).not.toContain('inert');
    expect(html).not.toContain('aria-hidden="true"><section');
    expect(older).toContain('<a href="#w-c-2-1">A newer version is below.</a>');
    expect(older).not.toContain('aria-live');
    expect(buttons(newer).filter((b) => b.includes('disabled'))).toHaveLength(0);
    expect(html).toContain('id="w-c-2-1" tabindex="-1"');
  });

  it('a mixed card (commit plus navigate): the navigate button stays enabled, the decisions are off', () => {
    const mixed = (id: string) => card(id, 'confirm', 'confirm_card', { lead: 'Check.' }, [act('confirm', 'commit', 'Confirm booking'), act('open', 'navigate', 'Read the rules')]);
    const html = render([msg('m1', 'assistant', [ui(mixed('c-1-1')), ui(mixed('c-2-1'))])]);
    const older = html.split('<form')[0].split('Check.')[1].split('Check.')[0];
    const [confirmBtn, openBtn] = buttons(older);
    expect(confirmBtn).toContain('disabled');
    expect(openBtn).not.toContain('disabled');
  });

  it('a select-only card and a dismiss-only card are retired too; a link-out-only card is not', () => {
    const list = (id: string) => card(id, 'slots', 'choice_list', { lead: 'Slots.', slots: [{ id: 's1', label: 'Sat' }] }, [act('select', 'select', 'Choose')]);
    const bye = (id: string) => card(id, 'bye', 'handoff_card', { lead: 'Help?' }, [act('dismiss', 'dismiss', 'No thanks')]);
    const open = (id: string) => card(id, 'tracks', 'cover_carousel', { items: [{ id: 'a', title: 'A', link_id: 'l1' }, { id: 'b', title: 'B', link_id: 'l2' }], nav_labels: { previous: 'Previous', next: 'Next' } }, [act('open', 'navigate', 'Open')]);
    for (const make of [list, bye]) {
      const html = render([msg('m1', 'assistant', [ui(make('c-1-1')), ui(make('c-2-1'))])]);
      expect(supersededBy([msg('m1', 'assistant', [ui(make('c-1-1')), ui(make('c-2-1'))])] as never).get('c-1-1')).toBe('c-2-1');
      const older = html.split('<form')[0].split('<button')[1];
      expect(`<button${older}`).toContain('disabled');
    }
    const html = render([msg('m1', 'assistant', [ui(open('c-1-1')), ui(open('c-2-1'))])]);
    expect(html).not.toContain('class="superseded"');
    for (const b of buttons(html.split('<form')[0]).filter((x) => x.includes('cover-tile'))) expect(b).not.toContain('disabled');
  });

  it('a newer list card with no items does not retire the older one', () => {
    const list = (id: string, slots: unknown[]) => card(id, 'slots', 'choice_list', { lead: 'Slots.', slots }, [act('select', 'select', 'Choose')]);
    expect(supersededBy([msg('m1', 'assistant', [ui(list('c-1-1', [{ id: 's1', label: 'Sat' }])), ui(list('c-2-1', []))])] as never).size).toBe(0);
    expect(supersededBy([msg('m1', 'assistant', [ui(list('c-1-1', [{ id: 's1', label: 'Sat' }])), ui(list('c-2-1', [{ id: 's2', label: 'Sun' }]))])] as never).get('c-1-1')).toBe('c-2-1');
  });

  it('option chips: the older set is disabled, and a newer set with no options retires nothing', () => {
    const chips = (id: string, options: unknown[]) => card(id, 'topics', 'option_chips', { lead: 'Pick one.', options }, [act('select', 'select', 'Choose')]);
    const one = [{ id: 'o1', label: 'Prices' }];
    const html = render([msg('m1', 'assistant', [ui(chips('c-1-1', one)), ui(chips('c-2-1', one))])], { superseded: { en: 'A newer version is below.' } });
    const [older, newer] = split(html, 'c-2-1');
    expect(buttons(older).filter((b) => b.includes('class="chip"'))[0]).toContain('disabled');
    expect(buttons(newer).filter((b) => b.includes('class="chip"'))[0]).not.toContain('disabled');
    expect(supersededBy([msg('m1', 'assistant', [ui(chips('c-1-1', one)), ui(chips('c-2-1', []))])] as never).size).toBe(0);
  });

  it('a retired hand-off card disables its contact fields, its summary tick and its quote ticks', () => {
    const hand = (id: string, step: boolean) => ({ ...card(id, 'help', 'handoff_card', { lead: 'Help?', summary: 'Wants a person.', summary_label: 'AI summary', quote_options: [{ turn: 1, text: 'Can I talk to a person?' }] }, [act('send', 'commit', 'Send'), act('dismiss', 'dismiss', 'No thanks')]),
      inputs: step ? { contactStep: { ask: 'Leave your details.', notes: [], fields: [{ id: 'handoff_email', kind: 'email', label: 'Email', placeholder: 'Type your email…' }] } } : { contact: { label: 'Email', kind: 'email' } } });
    for (const step of [false, true]) {
      const html = render([msg('m1', 'assistant', [ui(hand('c-1-1', step)), ui(hand('c-2-1', step))])]);
      const older = html.split('class="superseded"')[1].split('<form')[0].split('<section')[1];
      const inputs = older.match(/<input[^>]*>/g) ?? [];
      expect(inputs.length).toBeGreaterThanOrEqual(3);
      for (const i of inputs) expect(i, i).toContain('disabled');
      expect(older).toContain('Wants a person.');
    }
  });

  it('the anchor follows the older card language, not the page language', () => {
    const html = render([msg('m1', 'assistant', [ui(confirm('c-1-1'))], 'ro'), msg('m2', 'assistant', [ui(confirm('c-2-1'))], 'en')], { superseded: { ro: 'O versiune mai noua.' } });
    expect(html).toContain('id="w-c-2-1" tabindex="-1"');
    expect(html).toContain('O versiune mai noua.');
  });

  it('the note is in the language of the older card message', () => {
    const html = render([msg('m1', 'assistant', [ui(confirm('c-1-1'))], 'ro'), msg('m2', 'assistant', [ui(confirm('c-2-1'))], 'en')], { superseded: { en: 'A newer version is below.', ro: 'O versiune mai noua e mai jos.' } });
    expect(html).toContain('O versiune mai noua e mai jos.');
    expect(html).not.toContain('A newer version is below.');
  });

  it('without a note for the language there is no note, no link, no anchor and no tabindex: undefined, {} and another language', () => {
    for (const superseded of [undefined, {}, { ro: 'O versiune mai noua.' }]) {
      const html = render([msg('m1', 'assistant', [ui(confirm('c-1-1')), ui(confirm('c-2-1'))])], { superseded });
      expect(html).not.toMatch(/<a[\s>]/);
      expect(html).not.toContain('tabindex');
      expect(html).not.toContain('id="w-');
      for (const b of buttons(html.split('<form')[0]).slice(0, 2)) expect(b).toContain('disabled');
    }
  });
});

describe('a part stranded by a stopped stream (D-325, GI-51)', () => {
  const stuck = msg('m1', 'assistant', [{ type: 'tool-show_confirm', toolCallId: 't1', state: 'input-streaming' }]);
  const user = msg('m2', 'user', [{ type: 'text', text: 'hello again' }]);

  it('the phase is none at ready or error and pending while a turn runs; approval states stay pending', () => {
    for (const s of ['input-streaming', 'input-available']) {
      expect(phaseOf(s, 'error')).toBe('none');
      expect(phaseOf(s, 'ready')).toBe('none');
      expect(phaseOf(s, 'streaming')).toBe('pending');
      expect(phaseOf(s, 'submitted')).toBe('pending');
      expect(phaseOf(s)).toBe('pending');
    }
    for (const s of ['approval-requested', 'approval-responded']) {
      expect(phaseOf(s, 'ready')).toBe('none');
      expect(phaseOf(s, 'error')).toBe('none');
      expect(phaseOf(s, 'streaming')).toBe('pending');
    }
    expect(phaseOf('output-available', 'error')).toBe('ready');
  });

  it('the newest message keeps its skeleton while streaming and loses it at error or ready', () => {
    expect(render([stuck], { status: 'streaming' })).toContain('skeleton');
    expect(render([stuck], { status: 'error' })).not.toContain('skeleton');
    expect(render([stuck], { status: 'ready' })).not.toContain('skeleton');
  });

  it('a part in an earlier failed reply stays blank while a later turn is submitted or streaming', () => {
    for (const status of ['submitted', 'streaming', 'ready', 'error']) expect(render([stuck, user], { status }), status).not.toContain('skeleton');
  });
});
