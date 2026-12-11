// canned.ts — approved-line turns (SPEC 16.3 step 4): the same chunk shape as an agent turn (start, a step, one text
// part, the components as `data-ui` parts, finish), with no model call. The start chunk carries the turn's language
// as message metadata `lang`, so the view can mark the utterance's language (E3-14).
// 1.8.0 (SPEC 31.11 K2, PLAN step 48): composedChunks streams the pieces in the order given, text and cards between
// them, so a closing shows its next step and link, then its card, then its closing line last (the view renders parts in
// order). A canned refusal never brings a hand-off card of its own (D-128): handle-turn.ts decides which cards go in.
import type { UIMessageChunk } from 'ai';
import type { UiPart } from './components';

export type Piece = { text: string } | { part: UiPart };

export function composedChunks(messageId: string, pieces: Piece[], lang?: string): UIMessageChunk[] {
  const out: UIMessageChunk[] = [{ type: 'start', messageId, ...(lang ? { messageMetadata: { lang } } : {}) }, { type: 'start-step' }];
  let n = 0;
  for (const p of pieces) {
    if ('part' in p) { out.push({ type: 'data-ui', id: p.part.instanceId, data: p.part } as UIMessageChunk); continue; }
    if (!p.text) continue;
    const id = n === 0 ? `${messageId}-t` : `${messageId}-t${n}`;
    n++;
    out.push({ type: 'text-start', id }, { type: 'text-delta', id, delta: p.text }, { type: 'text-end', id });
  }
  out.push({ type: 'finish-step' }, { type: 'finish' });
  return out;
}

export function streamOf(chunks: UIMessageChunk[]): ReadableStream<UIMessageChunk> {
  return new ReadableStream({ start(c) { for (const x of chunks) c.enqueue(x); c.close(); } });
}
