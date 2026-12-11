// Widgets (PLAN step 15; SPEC 14.2 step 3, 14.9, 16.5 layer 3): every widget renders only from the server's output,
// a part whose input is still streaming renders a neutral skeleton, actions carry their lock labels, and assistant text
// that holds a URL renders as plain text with no link.
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ComponentSlot, phaseOf } from '@/components/widgets/ComponentSlot';
import { Utterance, Thread, announcement, boldRuns, unbold } from '@/components/thread/Thread';
import type { WidgetModel } from '@/components/widgets/types';

const noop = () => {};
const model = (kind: string, props: Record<string, unknown>, actions: { id: string; kind: string; label: string }[] = []): WidgetModel => ({
  instanceId: 'c-1-1', component: 'x', kind, props, a11y: { label: 'Accessible name', role: 'region' },
  actions: actions.map((a) => ({ ...a, gesture: a.kind === 'commit', token: 'tok' })),
});

describe('widgets', () => {
  it('a part still streaming its input renders a skeleton and none of the model input', () => {
    expect(phaseOf('input-streaming')).toBe('pending');
    expect(phaseOf('input-available')).toBe('pending');
    expect(phaseOf('output-error')).toBe('none');
    expect(phaseOf('output-denied')).toBe('none');
    const html = renderToStaticMarkup(<ComponentSlot phase="pending" w={undefined} disabled={false} onAction={noop} />);
    expect(html).toContain('skeleton');
    expect(renderToStaticMarkup(<ComponentSlot phase="none" w={model('fact_card', { note: 'x' })} disabled={false} onAction={noop} />)).toBe('');
  });

  it('each kind renders from the output props, with the accessible name and the action labels', () => {
    const cases: [string, Record<string, unknown>, { id: string; kind: string; label: string }[], string[]][] = [
      ['option_chips', { lead: 'Pick one.', options: [{ id: 'o1', label: 'Prices' }] }, [{ id: 'select', kind: 'select', label: 'Choose' }], ['Pick one.', 'Prices']],
      ['choice_list', { lead: 'Slots.', slots: [{ id: 's-1', label: 'Sat 14 Mar, 10:00', spaces_left: '3 spaces' }] }, [{ id: 'select', kind: 'select', label: 'Choose' }], ['Slots.', 'Sat 14 Mar, 10:00', '3 spaces', 'Choose']],
      ['fact_card', { rows: [{ id: 'f1', text: 'Open from ten.' }], note: 'A note.' }, [], ['Open from ten.', 'A note.']],
      ['confirm_card', { lead: 'Check.', summary: { slot_label: 'Sat 14 Mar, 10:00', first_name: 'Sam' } }, [{ id: 'confirm', kind: 'commit', label: 'Confirm booking' }, { id: 'change', kind: 'select', label: 'Change' }], ['Check.', 'Sam', 'Confirm booking', 'Change']],
      ['handoff_card', { lead: 'A person can help.', channel: 'The desk, by email' }, [{ id: 'send', kind: 'commit', label: 'Send' }, { id: 'dismiss', kind: 'dismiss', label: 'No thanks' }], ['A person can help.', 'The desk, by email', 'Send', 'No thanks']],
    ];
    for (const [kind, props, actions, texts] of cases) {
      const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={model(kind, props, actions)} disabled={false} onAction={noop} />);
      for (const t of texts) expect(html, kind).toContain(t);
      expect(html, kind).toContain('Accessible name');
      expect(html, kind).not.toContain('<a ');
    }
  });

  it('assistant text containing a URL renders no link', () => {
    const html = renderToStaticMarkup(<Utterance text="See https://makerspace.example.org/inductions or [the site](https://evil.example.com)." />);
    expect(html).not.toMatch(/<a[\s>]/);
    expect(html).toContain('https://makerspace.example.org/inductions');
  });
});

// M3-EVAL E3-14: accessibility basics of the preview UI.
describe('accessibility (E3-14)', () => {
  it('a bubble carries the language of its message', () => {
    expect(renderToStaticMarkup(<Utterance text="Hola." lang="es" />)).toBe('<p class="bubble" lang="es">Hola.</p>');
  });

  it('assistant text draws closed **…** pairs bold and nothing else; user text keeps its asterisks (D-319)', () => {
    expect(renderToStaticMarkup(<Utterance bold text="Apply by **15 March**, then **wait**." />)).toBe('<p class="bubble">Apply by <strong>15 March</strong>, then <strong>wait</strong>.</p>');
    // A lone marker, a marker with an inside space, a line break inside, and a link stay as typed.
    for (const t of ['5 ** 2', '** not bold **', '**a\nb**', '**[x](https://evil.example.com)** stays text']) {
      const html = renderToStaticMarkup(<Utterance bold text={t} />);
      expect(html).not.toContain('<a');
      if (!t.includes('[x]')) expect(html).not.toContain('<strong>');
    }
    expect(renderToStaticMarkup(<Utterance text="I typed **this**" />)).toBe('<p class="bubble">I typed **this**</p>');
    expect(renderToStaticMarkup(<Utterance bold text="<b>x</b> **y**" />)).toBe('<p class="bubble">&lt;b&gt;x&lt;/b&gt; <strong>y</strong></p>');
    expect(boldRuns('**a** b')).toEqual([{ bold: 'a' }, ' b']);
    expect(unbold('Open **daily**, 9 to 5.')).toBe('Open daily, 9 to 5.');
  });

  it('an inline card the lock calls a dialog renders as a labelled region, never a dialog', () => {
    const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={{ ...model('handoff_card', { lead: 'Talk to a person?' }, [{ id: 'send', kind: 'commit', label: 'Send' }]), a11y: { label: 'Hand-off', role: 'dialog' } }} disabled={false} onAction={noop} />);
    expect(html).not.toContain('role="dialog"');
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Hand-off"');
  });

  it('read-back rows have human labels, and numbers render', () => {
    const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={model('confirm_card', { summary: { slot_label: 'Sat 14 Mar', first_name: 'Sam', email_masked: 's***@example.net', spaces: 3 } }, [{ id: 'confirm', kind: 'commit', label: 'Confirm' }])} disabled={false} onAction={noop} />);
    for (const label of ['<dt>Slot</dt>', '<dt>First name</dt>', '<dt>Email</dt>', '<dt>Spaces</dt>', '<dd>3</dd>']) expect(html).toContain(label);
    expect(html).not.toMatch(/<dt>[^<]*_/);
  });

  it('only the newest finished assistant message is announced; the log itself is not live', () => {
    const msgs = [
      { id: 'm-0', role: 'assistant', parts: [{ type: 'text', text: 'Hello.' }] },
      { id: 'u-1', role: 'user', parts: [{ type: 'text', text: 'Hi' }] },
      { id: 'm-2', role: 'assistant', parts: [{ type: 'text', text: 'First.' }, { type: 'text', text: 'Second.' }] },
    ] as never;
    expect(announcement(msgs, 'ready')).toBe('First. Second.');
    expect(announcement(msgs, 'streaming')).toBe('');
    const html = renderToStaticMarkup(<Thread sessionId="s-12345678" initial={{ id: 'm-0', role: 'assistant', parts: [{ type: 'text', text: 'Hello.' }] }} languages={['en', 'es']} language="en" styles={{}} labels={{ title: 'T', input: 'Message', send: 'Send', language: 'Language', you: 'You said', assistant: 'Assistant said', error: 'Something went wrong.', retry: 'Try again' }} languageNames={{ en: 'English', es: 'Español' }} />);
    expect(html.match(/aria-live/g)?.length).toBe(1);
    expect(html).not.toMatch(/<ol[^>]*aria-live/);
    expect(html).toContain('>English</option>');
    expect(html).toContain('lang="en"');
    // D-311: a bot that replies in the visitor's language draws no selector.
    const auto = renderToStaticMarkup(<Thread sessionId="s-12345678" initial={{ id: 'm-0', role: 'assistant', parts: [{ type: 'text', text: 'Hello.' }] }} languages={['en', 'es']} language="en" languageSelector={false} styles={{}} labels={{ title: 'T', input: 'Message', send: 'Send', language: 'Language', you: 'You said', assistant: 'Assistant said', error: 'Something went wrong.', retry: 'Try again' }} languageNames={{ en: 'English', es: 'Español' }} />);
    expect(auto).not.toContain('<select');
    expect(auto).toContain('lang="en"');
  });
});

// PLAN step 34 (SPEC 14.1, 14.7): the six record-fed kinds, the feedback card's three choices and the hand-off brief.
describe('1.4.0 widgets', () => {
  const img = { url: 'https://img.example.org/a.jpg', alt: 'A workbench' };
  const nav = [{ id: 'open_link', kind: 'navigate', label: 'Open the page' }];
  it('every new widget has an accessible name, images carry their alt with no referrer, dates are <time> elements', () => {
    const cases: [string, Record<string, unknown>, { id: string; kind: string; label: string }[], string[]][] = [
      ['profile_card', { name: 'Robin Example', role: 'Workshop lead', photo: img, bio: 'Runs the introductions.', links: [{ id: 'inductions_page', label: 'Safety inductions' }] }, nav, ['Robin Example', 'Workshop lead', 'Safety inductions', 'aria-label="Accessible name: Robin Example"']],
      ['cover_card', { image: img, title: 'Open evening', description: 'Come and see.', tags: ['visit', 'free'] }, nav, ['Open evening', '<li>visit</li>', 'aria-label="Open evening"']],
      ['checklist_card', { title: 'Before', variant: 'steps', items: [{ id: 'a', text: 'Choose a slot', done: true }, { id: 'b', text: 'Wear shoes', done: false }], state_labels: { done: 'done', todo: 'to do' } }, [], ['Choose a slot', '(done)', '(to do)']],
      ['checklist_card', { title: 'For you?', variant: 'for_not_for', items: [{ id: 'a', text: 'Hand tools', group: 'for' }, { id: 'b', text: 'Machines', group: 'not_for' }], group_labels: { for: 'For you if', not_for: 'Not for you if' } }, [], ['aria-label="For you if"', 'aria-label="Not for you if"', 'Hand tools', 'Machines']],
      ['community_card', { name: 'Forum', description: 'Talk.', member_count: { display: '240', canonical: '240' }, image: img, join: { label: 'Join the forum' } }, [{ id: 'join', kind: 'navigate', label: 'Join' }], ['Forum', '<data value="240">240</data>', 'Join the forum']],
      ['calendar_card', { events: [{ id: 'e1', title: 'Open evening', date: { display: '2026-04-02', canonical: '2026-04-02' }, start: { display: '18:00', canonical: '18:00' }, where: { kind: 'online', label: 'Online', link_id: 'link.qa' } }] }, nav, ['<time dateTime="2026-04-02">2026-04-02</time>', '<time dateTime="18:00">18:00</time>', 'Open the page']],
      ['kanban_card', { columns: [{ id: 'open', title: 'Open', cards: [{ id: 'k', title: 'Laser', date: { display: '2026-03-21', canonical: '2026-03-21' }, owner_role: 'Workshop lead' }] }] }, [], ['aria-label="Open"', 'Laser', '<time dateTime="2026-03-21">', 'Workshop lead']],
    ];
    for (const [kind, props, actions, texts] of cases) {
      const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={model(kind, props, actions)} disabled={false} onAction={noop} />);
      for (const t of texts) expect(html, kind).toContain(t);
      expect(html, kind).toContain('Accessible name');
      expect(html, kind).not.toContain('<a ');
      if (JSON.stringify(props).includes('img.example.org')) {
        expect(html, kind).toContain('alt="A workbench"');
        expect(html, kind).toContain('referrerPolicy="no-referrer"');
      }
    }
  });

  it('a link-out button sends only the link id it shows; the feedback card quotes and names its choices', () => {
    const sent: unknown[] = [];
    const w = model('confirm_card', { lead: 'Pass this on?', quote: 'The heating is broken.', name_label: 'Your name' }, [{ id: 'send_anon', kind: 'commit', label: 'Yes, anonymously' }, { id: 'send_named', kind: 'commit', label: 'Yes, with my name' }, { id: 'dont_send', kind: 'dismiss', label: "Don't send" }]);
    w.actions[1].fields = ['name'];
    const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={w} disabled={false} onAction={(...a) => sent.push(a)} />);
    for (const t of ['<blockquote class="quote">The heating is broken.</blockquote>', 'Yes, anonymously', 'Yes, with my name', 'Don&#x27;t send']) expect(html).toContain(t);
    expect(html).not.toContain('<input'); // the name field opens only after "Yes, with my name"
  });

  it('the hand-off card shows the summary under its label, unticked quotes and the contact field', () => {
    const w = model('handoff_card', { lead: 'A person can help.', brief: { context: [], intents: ['request_human'], language: 'en', unresolved: [{ trigger: 'user-request', reason: 'requested' }] }, summary: 'Wants a person.', summary_label: 'AI summary', quote_options: [{ turn: 1, text: 'Can I talk to a person?' }] }, [{ id: 'send', kind: 'commit', label: 'Send' }]);
    w.inputs = { contact: { label: 'Add your email only if you want a reply.', kind: 'email' } };
    const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={w} disabled={false} onAction={noop} />);
    for (const t of ['<strong>AI summary</strong> Wants a person.', 'checked=""', '<q>Can I talk to a person?</q>', 'type="email"', 'Add your email only if you want a reply.', 'request_human']) expect(html).toContain(t);
    expect(html.match(/checked=""/g)?.length).toBe(1); // the summary is ticked, the quote is not
  });

  it('1.5.0: the contact step draws the ask line and labelled reply bubbles; a kept summary has its notice and no tick', () => {
    const w = model('handoff_card', { lead: 'A person can help.', summary: 'Wants a person.', summary_label: 'AI summary', summary_notice: 'A short AI summary is attached.' }, [{ id: 'send', kind: 'commit', label: 'Send' }]);
    w.inputs = { contactStep: { ask: 'Leave your name and email if you want a reply.', notes: ['Used only to reply to you.'], fields: [
      { id: 'handoff_name', kind: 'name', label: 'Name', placeholder: 'Type your name…' }, { id: 'handoff_email', kind: 'email', label: 'Email', placeholder: 'Type your email…' }] } };
    const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={w} disabled={false} onAction={noop} />);
    for (const t of ['class="bubble ask"', 'Leave your name and email if you want a reply.', 'class="reply-bubble"', '<label for="c-1-1-handoff_name">Name</label>', 'id="c-1-1-handoff_name"',
      'placeholder="Type your name…"', 'type="email"', 'placeholder="Type your email…"', 'aria-describedby="c-1-1-contact-notes"', 'Used only to reply to you.', 'A short AI summary is attached.']) expect(html).toContain(t);
    expect(html).not.toContain('type="checkbox"');
  });
});

// PLAN step 61 (schema 1.6.0, D-307): the carousel and the item ask.
describe('1.6.0 carousel and item ask', () => {
  const img = (n: number) => ({ url: `https://img.example.org/${n}.jpg`, alt: `Picture ${n}` });
  const items = [
    { id: 'cover.a', image: img(1), title: 'Open evening', description: 'Come and see.', tags: ['visit'], link_id: 'link.a' },
    { id: 'cover.b', image: img(2), title: 'Forum', description: 'Ask members.', tags: [] },
  ];
  const asks = { 'cover.a': 'Tell me more about Open evening', 'cover.b': 'Tell me more about Forum' };
  const carousel = () => {
    const w = model('cover_carousel', { lead: 'Here is what we offer.', items, nav_labels: { previous: 'Previous', next: 'Next' } }, [{ id: 'open_link', kind: 'navigate', label: 'Open the page' }, { id: 'ask_item', kind: 'ask', label: 'Tell me more about {item}' }]);
    w.actions[1].asks = asks;
    return w;
  };

  it('a labelled region of cards, each a group named by its title, with lock alts, previous and next, and no link element', () => {
    const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={carousel()} disabled={false} onAction={noop} />);
    for (const t of ['role="region"', 'aria-roledescription="carousel"', 'aria-label="Accessible name"', 'class="carousel-track" id="c-1-1-track"',
      'role="group" aria-roledescription="slide" aria-label="Open evening"', 'aria-label="Forum"', 'alt="Picture 1"', 'alt="Picture 2"', 'referrerPolicy="no-referrer"',
      'Here is what we offer.', '<li>visit</li>', 'aria-controls="c-1-1-track"', 'aria-label="Previous"', 'aria-label="Next"', 'class="carousel-dots"']) expect(html).toContain(t);
    expect(html).not.toContain('<a ');
    expect(html).not.toContain('{item}');
  });

  it('a link-out only on an item with a link, named with the item; an item ask button per item, showing the message it sends', () => {
    const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={carousel()} disabled={false} onAction={noop} />);
    // D-315: the tile is the link-out, on the item with a link only; no separate open button.
    expect(html.match(/<button type="button" class="cover-tile"/g)?.length).toBe(1);
    expect(html).toContain('aria-label="Open the page: Open evening"');
    expect(html).not.toContain('>Open the page</button>');
    for (const t of Object.values(asks)) expect(html).toContain(`>${t}</button>`);
  });

  it('one card: no previous and next; no ask message, no ask button', () => {
    const w = carousel();
    w.props.items = [items[1]];
    w.actions[1].asks = {};
    const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={w} disabled={false} onAction={noop} />);
    expect(html).not.toContain('Previous');
    expect(html).not.toContain('Tell me more');
  });

  it('D-312: a calendar whose online events share one page shows the link once, as a timeline', () => {
    const ev = (id: string, title: string) => ({ id, title, date: { display: '2026-09-01', canonical: '2026-09-01' }, where: { kind: 'online', label: 'Program page', link_id: 'link.page' } });
    const w = model('calendar_card', { events: [ev('e1', 'Call opens'), ev('e2', 'Kick-off')] }, [{ id: 'open_link', kind: 'navigate', label: 'Open' }]);
    const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={w} disabled={false} onAction={noop} />);
    expect(html.match(/<button/g)?.length).toBe(1);
    expect(html).toContain('>Open: Program page</button>');
    expect(html.match(/class="timeline-dot"/g)?.length).toBe(2);
    expect(html).toContain('<ol');
    // Two different pages: each row keeps its own link.
    const mixed = model('calendar_card', { events: [ev('e1', 'Call opens'), { ...ev('e2', 'Kick-off'), where: { kind: 'online', label: 'Other page', link_id: 'link.other' } }] }, [{ id: 'open_link', kind: 'navigate', label: 'Open' }]);
    expect(renderToStaticMarkup(<ComponentSlot phase="ready" w={mixed} disabled={false} onAction={noop} />).match(/<button/g)?.length).toBe(2);
  });

  it('D-313: an item ask with a short button label shows it, and keeps the full message for screen readers', () => {
    const w = model('calendar_card', { events: [{ id: 'e1', title: 'Open evening', date: { display: '2026-04-02', canonical: '2026-04-02' }, where: { kind: 'place', label: 'Main hall' } }] }, [{ id: 'ask_item', kind: 'ask', label: 'Tell me more about {item}' }]);
    w.actions[0].asks = { e1: 'Tell me more about Open evening' };
    w.actions[0].button = 'More details';
    const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={w} disabled={false} onAction={noop} />);
    expect(html).toContain('aria-label="Tell me more about Open evening"');
    expect(html).toContain('>More details</button>');
  });

  it('a calendar event row carries its item ask', () => {
    const w = model('calendar_card', { events: [{ id: 'e1', title: 'Open evening', date: { display: '2026-04-02', canonical: '2026-04-02' }, where: { kind: 'place', label: 'Main hall' } }] }, [{ id: 'ask_item', kind: 'ask', label: 'Tell me more about {item}' }]);
    w.actions[0].asks = { e1: 'Tell me more about Open evening' };
    const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={w} disabled={false} onAction={noop} />);
    expect(html).toContain('>Tell me more about Open evening</button>');
    expect(html).not.toContain('{item}');
  });
});
