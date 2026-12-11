// interview-bank.mjs — the owner interview question bank (SPEC 7.4) and the empty lock draft (SPEC 6.4, 20).
//
// loadBank() -> [{ id, group, question }] parsed from references/interview.md, the single source of the bank
//   (a test checks it equals SPEC 7.4). Throws when the table is missing or its ids are not q01..qNN in order.
// emptyInterview(bank) -> the capture/interview.json record `cm init` writes: every question, empty answers.
// emptyLock({ id, name, languages, date, ownerRole }) -> a lock draft with every required section present and
//   empty. It is deliberately not valid: `cm freeze --draft` names what is missing (no sources, no intents, no
//   approved content ...), so a new bot fails G0 for the right reasons until capture and the interview fill it.
import { readFileSync } from 'node:fs';

const BANK = new URL('../../references/interview.md', import.meta.url);

export function loadBank() {
  const rows = [...readFileSync(BANK, 'utf8').matchAll(/^\| (q\d\d) \| ([^|]+) \| ([^|]+) \|$/gm)]
    .map((m) => ({ id: m[1], group: m[2].trim(), question: m[3].trim() }));
  if (!rows.length) throw new Error('references/interview.md has no question bank table');
  rows.forEach((r, i) => { if (r.id !== `q${String(i + 1).padStart(2, '0')}`) throw new Error(`interview bank: row ${i + 1} has id ${r.id}`); });
  return rows;
}

export function emptyInterview(bank) {
  return {
    id: 'int-01',
    date: '',
    respondent_role: '',
    note: 'Fill from the owner, in the owner\'s words (references/interview.md). Never answer on the owner\'s behalf.',
    answers: bank.map((q) => ({ id: q.id, question: q.question, answer: '', summary: '' })),
  };
}

export function emptyLock({ id, name, languages, date, ownerRole = 'Owner' }) {
  const per = (v) => Object.fromEntries(languages.map((l) => [l, v]));
  const dflt = { class: 'default', decided: date };
  return {
    meta: {
      id, name, schemaVersion: '1.2.0', version: '0.1.0', languages, defaultLanguage: languages[0], lineage: [],
      channels: ['web'], created: date, updated: date, owner: { role: ownerRole }, status: 'draft', engine: { minVersion: '0.1.0' },
    },
    sources: [],
    interviews: [],
    decisions: [],
    facts: [],
    audiences: [],
    persona: { address_form: per('informal'), traits: [], provenance: dflt },
    style: {
      per_language: per({
        emoji: 'strip', folds: [], max_questions_per_turn: 1, max_words_per_turn: 60,
        number_format: { decimal: '.', group: ',' }, options_cap: { buttons: 4 }, question_last: true,
      }),
      repeat_ack_window: 2,
      provenance: dflt,
    },
    approved_content: [],
    banned: { behaviours: [], phrases: [], self_claims: per([]), substitutes: [] },
    scope: { in: [], out: [], forbidden_topics: [] },
    intents: [],
    slots: [],
    flows: [],
    repair: { ladders: [] },
    escalation: { channels: [], triggers: [], payload: { fields: ['intent', 'reason', 'language'], exclude_personal_without_consent: true } },
    tools: [],
    components: [],
    commitments: [],
    privacy: { fields: [], never_send: [] },
    switches: [],
    links: [],
    terms: [],
    // SPEC 6.4.26 (1.4.0): free voice by default; approved-only is the builder's explicit choice (CM-LOCK-032 warns).
    voice: { default: 'free', provenance: dflt },
  };
}
