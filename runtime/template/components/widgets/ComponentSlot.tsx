// ComponentSlot.tsx — one component on screen (SPEC 14.2, 14.9). A show tool's part maps its state to a phase: while the
// input streams, a neutral skeleton (partial model input is never shown); at output-available, the widget drawn from
// the server's output (the `data-ui` part the server sent after it); an error or a denial draws nothing. A flow node's
// component has no tool part: its `data-ui` part is the output. Actions stay disabled until the output is there.
// A part still pending when the chat status is `ready` or `error` (the stream stopped or failed mid-input) draws nothing,
// not a skeleton that never finishes (D-325, GI-51); the thread's alert carries the retry.
import type { OnAction, WidgetModel } from './types';
import { KINDS } from './kinds';

export type Phase = 'pending' | 'ready' | 'none';

export function phaseOf(state: string | undefined, status?: string): Phase {
  if (state === 'output-available') return 'ready';
  // Every pending state alike: approvals are decided on the server inside the stream and a client approval is refused, so a
  // part left in an approval state by a dropped stream is as stranded as one left mid-input (D-325).
  if (state === 'input-streaming' || state === 'input-available' || state === 'approval-requested' || state === 'approval-responded') return status === 'ready' || status === 'error' ? 'none' : 'pending';
  return 'none';
}

export function ComponentSlot({ phase, w, disabled, retired, onAction }: { phase: Phase; w: WidgetModel | undefined; disabled: boolean; retired?: boolean; onAction: OnAction }) {
  if (phase === 'pending') return <div className="widget skeleton" aria-hidden="true" />;
  if (phase !== 'ready' || !w) return null;
  const R = KINDS[w.kind];
  return R ? <R w={w} disabled={disabled} retired={retired} onAction={onAction} /> : null;
}
