// D-325: the one-field input a confirm card opens for a typed value (the named feedback send) is disabled once the card is
// retired. The form opens on a click, so the `naming` state is forced here (React's useState is mocked for its null start).
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react', async (orig) => {
  const r = await orig<typeof import('react')>();
  return { ...r, useState: ((init: unknown) => (init === null ? ['send', () => {}] : r.useState(init as never))) as typeof r.useState };
});
import { ComponentSlot } from '@/components/widgets/ComponentSlot';

const w = { instanceId: 'c-1-1', component: 'fb', kind: 'confirm_card', props: { lead: 'Send it?' }, a11y: { label: 'Feedback', role: 'region' },
  actions: [{ id: 'send', kind: 'commit', label: 'Send', gesture: true, token: 'tok', fields: ['name'] }] };

describe('a retired confirm card with its name form open (D-325)', () => {
  it('disables the name field and its submit; a live card keeps them enabled', () => {
    const field = (retired: boolean) => renderToStaticMarkup(<ComponentSlot phase="ready" w={w} disabled={false} retired={retired} onAction={() => {}} />).match(/<input[^>]*>/)![0];
    expect(field(false)).not.toContain('disabled');
    expect(field(true)).toContain('disabled');
    const html = renderToStaticMarkup(<ComponentSlot phase="ready" w={w} disabled={false} retired onAction={() => {}} />);
    expect(html.match(/<button type="submit"[^>]*>/)![0]).toContain('disabled');
  });
});
