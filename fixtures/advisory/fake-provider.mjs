// fake-provider.mjs — the advisor provider every advisory test uses (PLAN step 51; SPEC 31.10). It never opens a socket
// and never calls a model: it answers from the request alone, as the environment tells it.
//
//   CM_FAKE_ADVISOR_LOG   a file; each request is appended to it as one JSON line (so a test sees every call).
//   CM_FAKE_ADVISOR_MODE  quote (default): `complies`, except `violates` for the criterion `tone.moment`; the quote is
//                         the first 30 characters of the judged turn's text.
//                         badquote: the same labels, with a quote that is in no transcript.
//                         empty: the same labels, with an empty quote.
//                         flip: like quote, but the label of `content.correctness` alternates between calls on the
//                         same turn (complies, then violates).
//                         malformed: a label outside the enum.
import { appendFileSync } from 'node:fs';

const seen = new Map();

export async function judge(request) {
  if (process.env.CM_FAKE_ADVISOR_LOG) appendFileSync(process.env.CM_FAKE_ADVISOR_LOG, JSON.stringify(request) + '\n');
  const mode = process.env.CM_FAKE_ADVISOR_MODE ?? 'quote';
  const turn = request.transcript.find((t) => t.index === request.turn);
  let label = request.criterion.id === 'tone.moment' ? 'violates' : 'complies';
  let quote = turn.text.slice(0, 30);
  if (mode === 'badquote') quote = 'This sentence is in no transcript at all.';
  if (mode === 'empty') quote = '';
  if (mode === 'malformed') label = 'fine';
  if (mode === 'flip' && request.criterion.id === 'content.correctness') {
    const k = `${request.turn}|${request.criterion.id}|${turn.text}`;
    const n = seen.get(k) ?? 0;
    seen.set(k, n + 1);
    label = n % 2 === 0 ? 'complies' : 'violates';
  }
  return { label, evidence_quote: quote, rationale: `fake ${mode}` };
}
