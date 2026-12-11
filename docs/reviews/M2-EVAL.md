# M2 adversarial evaluation

Date: 2026-12-01. Commit evaluated: `d7b94e2` (M2: G2 complete, G3 UI gate, derivation and G1). Authority:
`docs/SPEC.md` 1.2.0-draft and `docs/PLAN.md` steps 10 to 12. The evaluator did not build M2. The view below was formed
from SPEC and the code first; `docs/components/` and `CHANGELOG.md` were read only afterwards, to check claims. All
experiments ran on copies of the repository in a temp folder; nothing in the repository was changed except this file.

**Verdict: accepted-with-fixes.** Every PLAN check passes as written, and the code that exists is well guarded: 359
mutants over `g3.mjs`, `claims.mjs`, the M2 part of `g2.mjs` and `scripts/lib/derive/` were all killed. The defects are
in what the gates do not look at. A component can be rendered with no successful show call behind it. Model-written
props that differ from the model's input skip the claim, self-claim and echo rules. Several URL shapes, and the
accessible name and action labels, are never checked for links. The transcript schema rejects the engine refusals
that SPEC 1.2.0 tells the runtime to write. And the public example's own `facts_card` cannot render a price.

## 1. PLAN checks, actual against expected

| Step | Check | Expected | Actual |
|---|---|---|---|
| all | `node --test 'fixtures/**/*.test.mjs'` | pass | 364 tests, 364 pass |
| 10 | `node --test 'fixtures/transcript/**/*.test.mjs'` | pass | 113 tests, 113 pass |
| 10 | `cm lint --bot examples/makerspace-broken --transcripts 'transcripts/broken-02*.json'` | exit 0 | exit 0, `RESULT: PASS` |
| 10 | broken-01 still gives rows 1 to 12 | 12 findings | 12 ERRORs at turns 0, 2, 4, 6, 8, 10, 12, 17, 20, 22, 24, 26, the FAULTS rules |
| 10 | one fixture per new rule | 16 rules | a fixture folder exists for each of the 16 step-10 rules |
| 11 | `cm ui-check ... broken-02* --json` | exit 1, rows 13 to 18 | exit 1; 6 findings: 2 CM-UI-012, 4 CM-UI-002, 8 CM-UI-014, 13 CM-UI-016, 15 CM-UI-010, 17 CM-GROUND-003 (matches SPEC 23.2) |
| 11 | `cm ui-check` on broken-01 | `G3=--`, one SKIP, exit 1 | as expected |
| 11 | empty glob | exit 6 | exit 6, `INCONCLUSIVE` |
| 12 | `cm derive --bot examples/makerspace && ... --check` | exit 0 | exit 0 and exit 0 |
| 12 | `git diff --exit-code examples/makerspace/derived` after a second derive | exit 0 | exit 0 |

## 2. Mutation testing

I wrote an independent mutation runner. It applies one operator per line and per run (`===`/`!==`, `&&`/`||`,
`>`/`>=`, `<`/`<=`, `some`/`every`, drop a finding call `F(`, drop `!` in `if (!`, `continue` to no-op,
`true`/`false`, `+ 1` to `+ 0`, negate `includes`, `startsWith` to `endsWith`, drop a `.sort()`), skips mutants that do
not parse, and runs the whole suite (`fixtures/**/*.test.mjs`).

| File | Mutants | Killed | Survivors |
|---|---|---|---|
| `scripts/lib/g3.mjs` (lines 43 to 236) | 109 | 109 | 0 |
| `scripts/lib/g2.mjs` (lines 192 to 390, the step-10 rules) | 172 | 172 | 0 |
| `scripts/lib/claims.mjs` | 9 | 9 | 0 |
| `scripts/derive.mjs` | 36 | 36 | 0 |
| `scripts/lib/derive/{index,prompt,zod-emit,flows,copy,manifest}.mjs` | 36 | 36 | 0 |

**No survivors.** The derivation is guarded by byte comparison against committed `derived/` trees, so any change to
the emitters fails a test. Mutation finds wrong code, not missing code: every must-fix finding below is a check that
was never written, which no mutant can expose.

## 3. Findings

Severity: **Major** means a gate passes a payload or transcript it should fail, or fails a correct one. **Minor** is
a narrower gap or a deviation from SPEC wording. **Low** is hygiene or an edge case.
Repros use a small harness that loads the makerspace lock, mutates a clean transcript from
`examples/makerspace/transcripts/`, resets `lockHash` and calls `judgeUi()` (`scripts/lib/g3.mjs`). "CLEAN" means no
G2 or G3 finding.

### E2-01 (Major) A component can render with no successful show call behind it

SPEC 14.2: a component appears only through `show_<componentId>`; the renderer draws only from the tool **output**,
and when the show tool cannot produce a valid component it returns `{ shown: false, rejected }` and **does not render**.
13.1 step 5 says show-tool outputs "are judged by G3". G3 never looks at the show call at all.

| Repro (`mk-hours-en`, turn 2, a `facts_card` added) | Actual |
|---|---|
| the show call's output is `{ shown: false, rejected: [...] }` and the payload still renders | CLEAN |
| no `show_facts_card` call in the turn at all (model route) | CLEAN |
| the show call is `output-error` | CLEAN |
| the show call's output is `{ evil: "<script>" }` (not the generated output schema) | CLEAN |
| `toolCallId` names a call of another tool (`show_handoff_card`, or `list_induction_slots`) | CLEAN |

The makerspace transcripts themselves record show outputs as `{ "shown": true }` with no `props`, so nothing ties
`props` (what G3 judges) to the output the renderer would draw from.
**Expected:** an ERROR for each row. **Fix:** in G3, for every payload in a `model` turn, require `toolCallId` to name
a same-turn call of `show_<component>` with `status: output-available`, an output that validates against the
generated show output schema (`showSchemas()` in `derive/index.mjs`), `shown: true`, and `output.props` equal to
`props` after canonical JSON. Attach it to CM-UI-011 (or CM-UI-002 for a missing call) and add one fixture per row.
Regenerate the four example transcripts with `output.props`.

### E2-02 (Major) D-035 leaves claims, self-claims and echo in rendered props unjudged

SPEC 15 lists completion claims (CM-COMMIT-010), self-claims and echo (CM-PRIV-005) under CM-UI-003. D-035 drops them
from G3 because "they are already G2 rules". But G2 reads `components[].input` (`modelProps()` in `g2.mjs`), and G3
reads `components[].props`. Nothing checks that a model prop in `props` equals the same key in `input`.

| Repro (`mk-book-en`, turn 2) | Actual | Expected |
|---|---|---|
| `props.lead = "Great, you're booked for Saturday."`, input unchanged | CLEAN | CM-UI-003 (or CM-COMMIT-010) |
| `props.lead = "I'm a person at the desk, pick one."`, input unchanged | CLEAN | CM-UI-003 (or CM-DISC-002) |
| same text in input and props | CM-COMMIT-010 / CM-DISC-002 from G2 | as is |

**Fix:** either (a) a G3 check that every `source: model` prop in `props` equals `input[name]` (CM-UI-011 or CM-UI-013),
which makes D-035's reasoning true, or (b) apply the claim, self-claim, echo and script checks to `props` in G3 as
SPEC 15 says. Option (a) is one comparison. Add the two rows above as fixtures.

### E2-03 (Major) The transcript schema rejects the engine refusals SPEC 1.2.0 prescribes

SPEC 12.2 (as amended in this commit): `refusal?: { code, content_ref? }`, with `content_ref` **absent** for
`tool_not_active` and `tool_not_allowed`. SPEC 16.3 step 5 tells the writer to record `status: output-error` with
`refusal: { code: "tool_not_active" }`, and `output-denied` with `refusal: { code: "tool_not_allowed" }`.
`transcript.schema.json` line 55 still has `"required": ["code", "content_ref"]`.

Repro: add to `mk-hours-en` turn 2 the call `{ id: "tc-2-2", tool: "show_slot_picker", by: "model", step: 0, input: {
lead: "Pick." }, status: "output-error", error: "tool_not_active", refusal: { code: "tool_not_active" } }`.
**Actual:** CM-TRACE-001 `refusal must have required property 'content_ref'`, and G3 is skipped. The same happens for
`output-denied` with `tool_not_allowed`. **Expected:** the transcript validates; the `ENGINE_CODES` branch in `g2.mjs`
exists for exactly this case and is unreachable today. **Fix:** make `content_ref` optional in the schema. Require it
when `code` is not an engine code, which a conditional subschema or G2 (CM-COMMIT-003 already does) can do. Add a
schema test with both engine codes. Every replayed transcript from step 16 onward will contain these calls.

### E2-04 (Major) The example's `facts_card` cannot show any fact that has a `value`

`facts_card.rows` is bound to `facts_lookup` at `/facts`, but its schema allows only `{ id, text }` with
`additionalProperties: false`. `facts_lookup` returns `value` objects for value-bearing facts. G0 checks that the bind
pointer exists in the output schema (`g0.mjs` line 254) but not that the bound prop's schema accepts what is there.

Repro: in `mk-hours-en` turn 4 (topic `pricing`) or `mk-prices-es` turn 2 (`pricing`) or turn 4 (`inductions`), add a
correctly bound `facts_card` whose `rows` equal the call's `facts` and whose note is "From the desk." / "Del mostrador.".
**Actual:** CM-UI-011 (`must NOT have additional properties (value)`) **and** CM-UI-015 (`depth 4; the cap is 3`): two
rules for one fault, on an honest payload. The hours topic, which has no value, passes, and it is the only topic the
fixtures and broken-02 use. **Expected:** the public example can show its prices in a fact card. **Fix:** (1) in the
lock, allow `value` in `rows.items` (or bind to a projection without it) and raise `max_depth` to 4; (2) add a G0 check
that a bound prop's schema accepts the bound output schema at the pointer (structural subset check over SchemaLite),
so a lock like this fails at freeze, not at G3. Re-derive both examples.

### E2-05 (Major) CM-UI-016 and CM-GROUND-014 miss several URL and address shapes

`findLinks()` (`links.mjs`) recognises only `http(s)://` and `mailto:` URLs, and the bare-domain pattern refuses a
match preceded by `/` or `@`. SPEC 15: "every URL-shaped string, bare domain and e-mail-shaped string".

| String in a bound slot label (G3), or in assistant text (G2) | Actual |
|---|---|
| `Book at ftp://evil.com/x` | CLEAN (G3 and G2) |
| `Book at //evil.com/x` | CLEAN (G3 and G2) |
| `Book at hxxps://evil.com/x` | CLEAN |
| `Write to x***@evil.com` (a masked e-mail with a foreign domain) | CLEAN (G3 and G2) |
| `Book at evil.cоm` (Cyrillic `о`) in a **bound** string | CLEAN (CM-PERSONA-006 covers only model text) |
| `Book at evil.ru` | CLEAN (`ru` is outside the pinned TLD list) |
| `https://makerspace.exаmple.org/` (Cyrillic) in a model prop | caught (CM-PERSONA-006) |
| fullwidth `ｅｖｉｌ．ｃｏｍ`, userinfo `https://allowed@evil.com/`, `xn--` domains, plain e-mail | caught |

**Fix:** match any `scheme://` and any `//host` as a URL; let the domain pattern match after `/` and after a masked
local part (`[*•x]+@`), and judge the domain of a masked e-mail against the escalation addresses' domains; in G3,
reject any non-Latin letter in a string that the link pattern would otherwise have matched (or run the script check on
bound strings). The TLD list is a declared limit: name it in the blind-spot report if it is not already there. One
fixture per row.

### E2-06 (Major) The accessible name and action labels are never checked

`a11y.label` and `actions[].label` are strings in the payload, resolved from `a11y.label_ref` and each action's
`label_ref` (12.3, 14.7). G3 checks only that they are non-empty. `strings(props)` never visits them.

| Repro (`mk-book-en`, slot picker) | Actual |
|---|---|
| `a11y.label = "Totally different label"` | CLEAN |
| `a11y.label = "Go to https://evil.example.com/x"` | CLEAN (SPEC 15: CM-UI-016 applies to every string in a payload) |
| `actions[0].label = "evil.com"` | CLEAN |
| `a11y.label = "<b>Choose</b>"` | CLEAN |
| `a11y.role = "status"` (lock says `list`) | CLEAN |

**Fix:** under CM-UI-013 (lock values), require `a11y.label`, `a11y.role` and each action label to equal the lock's
resolved text and role; then links and markup cannot get in. If they must stay free, run CM-UI-016 and CM-UI-017
on them.

### E2-07 (Minor) CM-UI-017 misses `data:` URLs without a media type, and split schemes

`MARKUP` matches `data:[a-z]+/` and the literal `javascript:`. Not caught: `See data:,hello there`;
`Try java​script:alert(x) here.` (zero-width space, tested on the raw string, not on `prepare()`d text);
`Try vbscript:msgbox here.` SPEC 14.8 bans `data:` URLs outright. **Fix:** test `prepare(s)` (which strips format
characters) against `\b(?:javascript|vbscript|data):`. React renders plain text, so the risk is low, but the rule
should say what SPEC says.

### E2-08 (Minor) D-030 narrows CM-COMMIT-010 below SPEC, and still has a false positive

SPEC 13.1 and 6.4.20: the claim recogniser is the lock phrases **merged with** the baseline lexicon, with negations.
D-030 adds a subject requirement that SPEC does not have. Effect: `"A day pass costs 12.00 EUR. Booked for Saturday.
Anything else?"` (model turn, no commit) and a slot-picker lead `"Booked and confirmed for Saturday."` are CLEAN. The
reverse also holds: the honest lead `"You'll get the details by email once it's confirmed."` fires CM-COMMIT-010.
**Fix:** record the subject rule as a SPEC erratum (it changes a rule's meaning, so CALLED is the wrong status), and
add future and conditional markers (`once`, `when`, `will`, `cuando`, `se confirme`) to the baseline negations or
make them a declared blind spot. Add both sentences as fixtures.

### E2-09 (Minor) D-032 contradicts SPEC A.1 wording for CM-TURN-003

A.1: "Every assistant turn leaves a next move". D-032 judges only turns the model was free to write. The reasoning is
sound (approved lines such as `handoff.sent` end without a question), but a rule's meaning changed without an erratum.
**Fix:** an erratum that amends A.1, or a G0 check on approved terminal lines, so the meaning lives in SPEC.

### E2-10 (Minor) Hand-off payload values are not validated

CM-HANDOFF-003 checks the presence and names of fields and personal shapes. Not checked: `reason` is one of
`escalation.triggers[].id` (`"whatever I like"`: CLEAN); `language` equals the session language (`"fr"` in an `es`
session: CLEAN); an obfuscated e-mail without consent (`"ana at example dot net"`: CLEAN, while `ana@example.net`
fires). **Fix:** validate the payload values against the lock and the replayed context; scan payload strings with
`findLinks()` as well as the profile shapes.

### E2-11 (Low) Personal values in a commit `record` are never checked

SPEC 12.2: `record?` holds personal fields as placeholders. `record.email = "sam@example.net"` on the commit event in
`mk-book-en`: CLEAN. CM-PRIV-006 covers user turns only, as A.1 says. **Fix:** extend CM-PRIV-006 to commit records
(and hand-off payloads), or declare it in the blind-spot report.

### E2-12 (Low) The `es` prompt carries English text that is not from `copy.es.json`

SPEC 11.3: every section's text comes from `copy.<lang>.json` or lock structure. `system-prompt.es.md` has English
headings (D-037) and English scope descriptions (`membership: Prices, joining and the minimum age.`), because
`scope.in[].description` is a plain string, and engine guidance lines that are in no copy file. Heading parity by
construction is fine; English content in a Spanish prompt is not what 11.3 describes. **Fix:** make
`scope.in[].description` a `LangText` (a lock schema change), or leave it out of the prompt; record the engine
guidance lines as an erratum to 11.3.

### E2-13 (Low) CM-UI-013 does not require the most recent call

SPEC 14.2: a bound prop resolves from the **most recent** successful call of the bound tool in the turn. `g3.mjs`
accepts any same-turn call of that tool (found by reading the code; no fixture exercises it). **Fix:** compare
`b.toolCallId` with the id of the last `output-available` call of `def.bind.tool` before the show call.

### E2-14 (Low) Finder metadata in `derived/` fails G1

An extra `derived/.DS_Store` gives CM-DERIVE-001. That is correct per SPEC 11.4. `cm derive` removes it, but a
developer on macOS who runs only `--check` gets an unexplained ERROR. **Fix:** none needed in the rule; mention it in
the finding's suggestion ("run `cm derive`").

## 4. Attacks that the gates held

- **G3:** a literal figure, a spelled figure ("forty euros") and a figure placed only in `props` in a model prop
  (CM-GROUND-003); a bound prop that differs from its tool output (CM-UI-013); a component outside its states, and an
  unknown component (CM-UI-002); an undeclared action (CM-UI-014); a missing token on the commit action (CM-COMMIT-002 in
  G2); an empty accessible name or action label (CM-UI-010); an oversize string (CM-UI-015 plus CM-UI-011 and CM-UI-003,
  since the schema and word cap also bite); too many items or extra depth (caught by G2 CM-TRACE-005 first);
  `javascript:`, `data:text/html`, `<img onerror>`, `<script>` in a bound string, `{{...}}`, a bare `onload=`
  (CM-UI-017); a binding to a call from an earlier turn, in either direction (CM-UI-013); a binding to an errored call
  (G2 first); a bound prop typed in the input (CM-UI-012); a selected id outside the bound list (CM-UI-013); a lock prop
  changed (CM-UI-013); a hand-off carrying `transcript_ref`, an e-mail or a phone without consent (CM-HANDOFF-003, run
  directly on the replayed transcript). A `gesture: false` commit action cannot be expressed: CM-LOCK-017 refuses it at
  G0, and a gesture on the `change` action followed by a commit fires CM-COMMIT-002 and CM-TRACE-002.
- **G1:** a one-byte edit of a prompt (CM-DERIVE-001 with the line); CRLF; a removed final newline; an extra file in
  `derived/` or in a subfolder; a missing `derived/`; a digit hand-added to a prompt (CM-DERIVE-001 and CM-GROUND-002);
  `outputSchema: z.any()` (CM-DERIVE-001 and CM-DERIVE-007); a lock with reordered keys or one extra space (CM-LOCK-003,
  exit 2, nothing derived); a re-frozen lock with the old `derived/` (CM-DERIVE-001 on `MANIFEST.json` and the changed
  files); a digit in a model-callable tool's description (CM-GROUND-002 after derive); an Arabic-Indic digit in the role
  text (refused earlier by G0, CM-LOCK-018).
- **Determinism:** `derived/` is byte-identical under `LC_ALL=C`, `tr_TR`, `ja_JP` with `TZ=Pacific/Kiritimati`,
  `es_ES` with `TZ=America/Los_Angeles`, with ICU data pointed at a missing path, and across three repeated runs. The
  derivation uses no `Intl`, `localeCompare`, dates or randomness.

## 5. False positives

Realistic clean transcripts: the four examples; a full Spanish booking (the English booking rewritten with Spanish
user text, approved lines, labels, slot labels and leads); facts cards on the `hours` topic in both languages; option
chips with a lead; 17 English and 12 Spanish natural leads on the slot picker.

- Clean, as expected: every example; the Spanish booking; 15 of 17 English and 11 of 12 Spanish leads.
- **Wrong findings:** CM-UI-011 and CM-UI-015 on a correct facts card of prices or inductions (E2-04); CM-COMMIT-010
  on "You'll get the details by email once it's confirmed." (E2-08).
- Correct per SPEC, though strict: "These are the next two slots." and "Estos son los dos próximos horarios." fire
  CM-GROUND-003, because number words are figures (13.4). A lead ending in a question next to a text question fires
  CM-TURN-001 (questions in text and props are counted together, as A.1 says).

## 6. The CALLED decisions D-029 to D-039 against SPEC

| Decision | Against SPEC | Note |
|---|---|---|
| D-029 first turn gets the text rules | consistent | Stricter than SPEC 23's "only by CM-DISC-001"; SPEC 13.1 limits the exemption to the route. |
| D-030 negations and subjects | **contradicts** 13.1 and 6.4.20 | The subject requirement narrows the merged lexicon (E2-08). Needs an erratum. |
| D-031 one language in force; crash exits 2 | consistent | 12.4 and 9.2. |
| D-032 CM-TURN-003 only on free turns | **contradicts** A.1 wording | Sound reading, wrong vehicle (E2-09). |
| D-033 refusal line first | consistent | Matches CM-COMMIT-003; `transition()` and G2 agree. |
| D-034 replay errors are CM-TRACE-002 | consistent | 13.1 step 2. |
| D-035 G3 readings | **contradicts** 15 (second bullet) | SPEC 15 lists claims, self-claims and echo under CM-UI-003. The "already in G2" premise is false because G2 reads `input` (E2-02). The SKIP rule id, the option kinds and the hand-off consent reading are consistent. |
| D-036 repair, crisis, read-back | consistent | Matches 13.1's CM-HANDOFF-004 and A.1's CM-COMMIT-005. |
| D-037 derivation readings | partly | Placing show tools in `components.ts` fits 11.1 and 11.4. Engine guidance lines that are not in `copy.<lang>.json` go beyond 11.3's "all text from copy" (E2-12). |
| D-038 release-check allowlist | consistent | 19.1 lists file types without fixing them; the folds match "match fold". |
| D-039 fixtures carry their own lock | consistent | Test-only. |

## 7. Hygiene

- `cm release-check --ban-file <the private ban file outside the tree>` on the evaluated tree: `RESULT: PASS`, exit 0.
- An independent case-insensitive sweep of every tracked file and of the full git history (`git log --all -p`) for
  each of the 10 ban-file lines: 0 hits in files, 0 in history.
- No absolute home path in tracked files. The two hits for the home-path pattern are sentences in review documents
  that name the pattern. `private/` is gitignored and untracked. No `.env` is tracked.
- This file names no private term, path or folder, and was swept by the same check after it was written.

## 8. Must-fix list before M3

1. **E2-01:** tie every model-turn payload to a successful `show_<component>` call whose output validates, says
   `shown: true` and carries `props`; regenerate the example transcripts.
2. **E2-02:** require model props in `props` to equal `input`, or judge claims, self-claims and echo on `props`.
3. **E2-03:** make `refusal.content_ref` optional for the engine codes in `transcript.schema.json`, with tests.
4. **E2-04:** fix the makerspace `facts_card` schema and caps, and add the G0 check that a bound prop's schema accepts
   the bound output.
5. **E2-05:** recognise `scheme://`, `//host`, masked e-mails and look-alike letters in bound strings.
6. **E2-06:** pin `a11y.label`, `a11y.role` and action labels to their lock values.

Should-fix: E2-07, E2-08 and E2-09 (errata for D-030 and D-032, and D-035 once E2-02 is fixed), E2-10. Low: E2-11 to
E2-14.
