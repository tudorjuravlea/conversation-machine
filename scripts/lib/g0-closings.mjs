// g0-closings.mjs — G0 part: closings (SPEC 31.11 K2). Built by PLAN step 48. Pure, like g0.mjs.
//
// checkClosings(lock, ctx) -> { findings: [{ rule, pointer, detail, level?, fix? }], reports?: { <file>: json } }
//   Called by runG0 (scripts/lib/g0.mjs) once per lock, after the v1 rules, with the same ctx (text(sid), span(span),
//   candidates(sid), bytes(locator), answerSummary(iid), atLeast(version): meta.schemaVersion is at least version).
//   runG0 keeps a finding only when its rule is one of RULE_IDS and `reported()` lets it through (v1, or later with
//   includeLater); a rule outside RULE_IDS is a programming error and throws. `level` defaults to the registry level;
//   `fix` defaults to fixFor() (every G0 ERROR has one, CM-META-007).
// CM-FLOW-007 (every lock; not a "1.5.0+" rule):
//   - every closing's refs resolve: next_step_ref and line_ref in approved_content, link_ref in links, component in
//     components; a `close` handler's closing and an end node's closing name a closing;
//   - line_ref is of kind `closing`;
//   - its component is allowed in every state where the closing can play (policy.mjs closingStates: `free` for a
//     `close` handler, the end node for a node) and has no action other than `navigate` (nothing is committed at a
//     goodbye, D-109);
//   - an end node with `closing` has no content_ref (the closing is its line);
//   - every `close` handler intent has a recogniser with phrases in every language of meta.languages.
import { closingStates } from './policy.mjs';

export const RULE_IDS = Object.freeze(['CM-FLOW-007']);

const RULE = 'CM-FLOW-007';

export function checkClosings(lock, ctx) {
  const findings = [];
  const F = (pointer, detail, fix) => findings.push({ rule: RULE, pointer, detail, ...(fix ? { fix: { text: fix } } : {}) });
  const content = new Map((lock.approved_content ?? []).map((c) => [c.key, c]));
  const links = new Set((lock.links ?? []).map((l) => l.id));
  const comps = new Map((lock.components ?? []).map((c) => [c.id, c]));
  const closings = new Set((lock.closings ?? []).map((c) => c.id));
  (lock.closings ?? []).forEach((c, k) => {
    const at = `/closings/${k}`;
    for (const field of ['next_step_ref', 'line_ref']) {
      if (c[field] !== undefined && !content.has(c[field])) F(`${at}/${field}`, `closing ${c.id}: ${field} ${c[field]} is not an approved content key`, `Point ${field} of closing ${c.id} at an approved content entry, or add that entry.`);
    }
    if (c.link_ref !== undefined && !links.has(c.link_ref)) F(`${at}/link_ref`, `closing ${c.id}: link_ref ${c.link_ref} is not a link`, `Point link_ref of closing ${c.id} at a declared link, or remove it.`);
    const line = content.get(c.line_ref);
    if (line && line.kind !== 'closing') F(`${at}/line_ref`, `closing ${c.id}: its line ${c.line_ref} is of kind ${line.kind}, not closing`, `Give closing ${c.id} a line of kind closing; the closing line comes last and says goodbye.`);
    if (c.component === undefined) return;
    const comp = comps.get(c.component);
    if (!comp) { F(`${at}/component`, `closing ${c.id}: component ${c.component} is not a component`, `Point the component of closing ${c.id} at a declared card, or remove it.`); return; }
    const bad = (comp.actions ?? []).filter((a) => a.kind !== 'navigate');
    if (bad.length) F(`${at}/component`, `closing ${c.id}: its card ${comp.id} has the action(s) ${bad.map((a) => `${a.id} (${a.kind})`).join(', ')}; a closing card may only link out`, `Give closing ${c.id} a card whose actions only navigate, or no card: nothing is committed at a goodbye.`);
    const off = closingStates(lock, c.id).filter((s) => !(comp.allowed_states ?? []).includes(s));
    if (off.length) F(`${at}/component`, `closing ${c.id}: its card ${comp.id} is not allowed in ${off.join(', ')}, where the closing plays`, `Add ${off.join(', ')} to the allowed_states of ${comp.id}, or give closing ${c.id} a card allowed there.`);
  });
  const langs = lock.meta?.languages ?? [];
  (lock.intents ?? []).forEach((it, i) => {
    if (it.handler?.kind !== 'close') return;
    const at = `/intents/${i}`;
    if (!closings.has(it.handler.closing)) F(`${at}/handler/closing`, `intent ${it.id}: its close handler names ${it.handler.closing === undefined ? 'no closing' : `closing ${it.handler.closing}, which does not exist`}`, `Name the closing intent ${it.id} plays in its handler (handler.closing).`);
    const missing = langs.filter((l) => !(it.recogniser?.phrases?.[l] ?? []).some((p) => String(p).trim()));
    if (missing.length) F(`${at}/recogniser`, `intent ${it.id}: a close intent has no recogniser phrases in ${missing.join(', ')}`, `Give intent ${it.id} recogniser phrases in ${missing.join(', ')} ("that's all, thanks"), with a corpus.`);
  });
  (lock.flows ?? []).forEach((f, fi) => f.nodes.forEach((n, ni) => {
    if (n.closing === undefined) return;
    const at = `/flows/${fi}/nodes/${ni}`;
    if (!closings.has(n.closing)) F(`${at}/closing`, `end node ${f.id}/${n.id} names closing ${n.closing}, which does not exist`, `Name a declared closing at ${f.id}/${n.id}, or remove its closing.`);
    if (n.content_ref !== undefined) F(`${at}/content_ref`, `end node ${f.id}/${n.id} has a closing and a content_ref ${n.content_ref}; the closing is its line`, `Remove the content_ref of ${f.id}/${n.id}, or put that line in the closing.`);
  }));
  return { findings };
}
