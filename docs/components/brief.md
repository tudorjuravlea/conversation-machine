# The hand-off brief and contact (PLAN step 32)

Files: `scripts/lib/brief.mjs` (`buildBrief`, `quoteOptions`, `cutAtWord`), `scripts/lib/textrules.mjs`
(`modelTextRejection`), `scripts/lib/g2.mjs` (CM-HANDOFF-010 event side, CM-PRIV-009), `scripts/lib/g3.mjs`
(CM-HANDOFF-010 card side; `brief` and `contact` payload keys for CM-HANDOFF-003 and 007),
`scripts/lib/component-schema.mjs` (`BRIEF_SCHEMA`, `QUOTE_OPTIONS_SCHEMA`), the lock schema (`payload.brief`,
`payload.contact`, field `brief`) and the transcript schema (gesture `redacted`).

## What it does

With `"brief"` in `escalation.payload.fields`, the hand-off card shows a brief computed from the replayed session, an
optional AI summary under its label and the user's last turns to quote; the Send gesture carries only the user's
choices and a contact typed into the card; the hand-off carries exactly that. G2 and G3 recompute every part.

## Tests

`fixtures/lib/brief.test.mjs` (12 tests; session fixture `fixtures/lib/brief-session.mjs`), fixtures
`fixtures/transcript/CM-HANDOFF-010`, `fixtures/transcript/CM-PRIV-009`, `fixtures/ui/CM-HANDOFF-010`. Decision D-061.

## Step 37 (M5 evaluation; D-067)

`quoteOptions` never offers a user turn typed inside a private-text flow (the anonymous feedback), or one whose next
assistant turn is inside it (E5-04, E5-15). With the AI summary on, the system prompt's hand-off section adds a line:
the summary holds only what the user asked and what is open, never who the user is or the model's reasoning (E5-19;
the gates do not judge it, blind spot 13).

## 1.5.0 (owner answers; D-068, D-070)

- **Contact step.** `contactStep(lock)` and `contactFieldIds(lock)` read the second form of `payload.contact`
  (`{ enabled, ask_ref, fields }`). The card draws the ask line as the assistant's bubble and each field as an input
  in the user's own reply bubble, with its label above the placeholder and the purpose and retention lines below;
  both fields optional. The gesture handler checks a name with the typed-name check and an e-mail or phone by shape,
  vaults each value and stores `contact: { <field id>: placeholder }`. G0 CM-LOCK-040 checks the declaration; G2
  CM-PRIV-009 checks each placeholder against the Send gesture's redaction entries.
- **Summary always included.** `summaryRemovable(lock)` is false with `brief.summary_removable: false`: the card gets
  the session prop `summary_notice` (approved `label.summary_attached`) when it shows a summary, has no tick, and a
  gesture with `include_summary: false` is refused. G0 CM-LOCK-042; CM-HANDOFF-010's G3 half checks the notice and its
  G2 half that the shown summary was sent.
- **Tests.** `fixtures/lib/owner-answers.test.mjs`, `runtime/template/tests/rules/owner-answers.test.ts`,
  `runtime/template/tests/app/widgets.test.tsx` (reply bubbles and labels), fixtures `fixtures/lock/CM-LOCK-040` and
  `CM-LOCK-042`.
