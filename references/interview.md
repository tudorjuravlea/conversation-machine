# Owner interview: question bank and procedure

The interview fills what content cannot: intent, boundaries, approvals and gaps (SPEC 7.4). Capture never answers
it. `cm init` writes `capture/interview.json` from the bank below; `cm capture` writes `capture/INTERVIEW.md`, a
sheet with the same questions plus what capture found (suspect lines, sources with no candidates, missing sources).

The table is the single source of the bank: `cm init` and `cm capture` parse it, and a test checks it equals SPEC
7.4. Question ids are stable. Never renumber, never reword a question in place.

## Procedure

1. Ask the questions in order, one group at a time. Ask the owner, not the agent's memory of the owner.
2. Record each answer in `capture/interview.json` under its question id: `answer` holds what the owner said,
   `summary` (at most 400 characters) restates it in the owner's own words. Never invent, soften or complete an
   answer. An unanswered question stays empty.
3. For q08 (1.8.0, SPEC 31.1 A4), also ask: "Is any of these figures approximate, an estimate, or someone else's
   claim?" Show the figures capture marked with `certainty_hint` and record, per fact, the owner's class (`firm`,
   `approximate`, `hedged` or `attributed`) and the words that carry it; for a claim, who makes it. The question row
   below is unchanged: this is how q08 is asked, not a new question.
4. For q09 and q10, show the owner the conflicts and gaps you found while drafting (two sources that disagree, a
   question no source answers). Record which source wins and whether each gap hands off or says it does not know.
5. For q14 and q26, show the exact sentences. The owner approves the words, not the idea.
6. Set `id`, `date` and `respondent_role` (a role, never a person's name). Then cite answers in the lock as
   `<interviewId>#<questionId>` (for example `int-01#q11`).
7. The interview record is NOT REGENERABLE. Back it up. Never write an answer on the owner's behalf: that is the
   blind spot verify names on every run (approvals and the interview record are self-attested).

## Bank (v1, 26 questions)

| Id | Group | Question |
|---|---|---|
| q01 | Purpose | In one sentence, what should this assistant do for people? |
| q02 | Purpose | What should it never do, even if asked nicely? |
| q03 | Audiences | Who writes to it? Name each group and what they usually want. |
| q04 | Audiences | Which group matters most if we can only serve one well? |
| q05 | Scope | Which questions should it answer itself? |
| q06 | Scope | Which questions must always go to a person, and why? |
| q07 | Scope | Which topics are off limits, and what should it say instead? |
| q08 | Facts | Which facts change often (prices, dates, hours), and who keeps them current? |
| q09 | Facts | Here are the conflicts capture found. Which source wins for each? |
| q10 | Facts | Here are the gaps capture found. For each: should it hand off, or say it does not know? |
| q11 | Hand-off | Where does a hand-off go (address or form), and is it monitored? |
| q12 | Hand-off | How fast does a person reply, and what should the assistant promise? |
| q13 | Hand-off | What should a hand-off carry: the question, the details given, the transcript? |
| q14 | Disclosure | How should it say it is automated? Approve the exact sentence. |
| q15 | Commitments | What may it do for someone (book, register, send)? |
| q16 | Commitments | For each action, what must the person see and confirm before it happens? |
| q17 | Privacy | What personal details may it ask for, and why? |
| q18 | Privacy | What may be kept, for how long, and what may be repeated back? |
| q19 | Voice | Pick three words for how it should sound, and three it must never sound like. |
| q20 | Voice | Which words do you avoid, and what do you say instead? |
| q21 | Languages | Which languages, and is the address formal or informal in each? |
| q22 | Languages | Any character rules (no emoji, no long dashes, diacritics kept or dropped)? |
| q23 | Safety | If someone is hurt, upset or in danger, what must it say first? |
| q24 | Switches | What changes by season or phase (open or closed bookings, campaigns)? |
| q25 | Success | What does a good conversation end with? |
| q26 | Approval | Approve the disclosure, the hand-off line and the gap line as written. |
