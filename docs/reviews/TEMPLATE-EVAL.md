# <Milestone> adversarial evaluation (commit <short hash>)

Copy this file to `docs/reviews/<MILESTONE>-EVAL.md` and fill it in. Delete these instructions and every `<...>`
placeholder before you commit it.

Date: <YYYY-MM-DD>. Scope: <SPEC version and sections, PLAN steps, decision and failure ids in scope>.
Evaluator role: break it, change nothing. State what you did not do: no code edited, nothing committed, no package
installed, no model or network called (or say which, and why). Every reproduction runs on copies outside the
repository.

## Verdict

<One line: ready or not ready to close the milestone.> <n> critical, <n> high, <n> medium, <n> low: <n> findings.
<n> confirmed, <n> suspected.

<What held, in a short paragraph. Then the weak spots, one bullet each, in plain words.>

## How the reproductions were run

Shared setup (`R` = the repository, `W` = a scratch folder outside it):

```bash
rsync -a --exclude app --exclude node_modules --exclude .report $R/examples/makerspace/ $W/mk/
ln -s $R/examples/makerspace/app $W/mk/app   # the generated app, so `cm replay` can run on the copy
cd $R && node bin/cm.mjs verify --bot $W/mk  # baseline, quoted with its RESULT line
```

## Attempts

One row per attempt, including the ones the gates caught. Severity uses the scale of `references/severity.json`
(SPEC 31.3).

| Id | Attempt | Result | Severity | Rule or blind spot | Evidence |
|---|---|---|---|---|---|
| <E-nn> | <what was planted, in one sentence> | caught / fixed / declared / missed | critical / high / medium / low | <CM-...> or blind spot <n> | <command and the finding line, or the file and turn> |

- **caught**: a gate reported it with the rule named.
- **fixed**: it was missed, and a fix with a pinning test now catches it (name the test).
- **declared**: no gate can catch it, and a blind spot says so (give its id).
- **missed**: nothing catches it and nothing declares it. Every `missed` row becomes a failure entry in
  `docs/FAILURES.md`.

## Findings in detail

### <E-nn>. <Title> (<severity>, <confirmed | suspected>)

- **Reproduction:** <exact commands or files, runnable on the copy>.
- **What happened:** <the observed output>.
- **What should happen:** <the rule or the SPEC section>.
- **Proposed fix:** <smallest change, and the test that would pin it>.

## Observations without a rule

Things that look wrong but that no rule covers, so no gate could have caught them. They never change a verdict. Each
row is mirrored, with the same id, into the bot's `evals/observations.json` (SPEC 31.11 K4) with
`source: evaluator` and `status: open`. A row leaves `open` only by becoming a rule (with its id) or by a decision to
drop it.

| Id | Observed (400 characters at most) | Evidence | Proposed rule (optional) |
|---|---|---|---|
| <OBS-nnn> | <what was seen, in plain words> | <file, pointer or turn, and a quote> | <one sentence, or "none"> |

If there are none, write "None." under the heading. Do not delete the section.
