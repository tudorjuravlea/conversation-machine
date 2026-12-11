# Contributing to Conversation Machine

Thank you for considering it. Three rules keep the project coherent. They are not optional.

## 1. The contract comes first

`CONTRACT.md` is the single source of truth for exit codes, verbs and flags, gate order, the rule registry counts,
the Node and Unicode pins, and the invariants. To change behaviour, change `CONTRACT.md` first, then make the code
follow it. `cm contract-guard` checks that the two agree: a change whose code disagrees with the contract fails.

The design behind the contract is `docs/SPEC.md`. Rule ids are never renumbered; a new id is appended at the end of
its group. A call made where the SPEC is silent goes into `docs/DECISIONS.md` as a `D-nnn` entry, and a mistake worth
remembering goes into `docs/FAILURES.md`.

## 2. Every check can fail

A gate that has never been red proves nothing. Every v1 rule has a one-fault negative fixture under
`fixtures/<gate>/<rule>/`, listed in its `manifest.json`. The fixture holds a clean base with exactly one planted
fault, and it must fire exactly its rule at its pointer. `cm negatives` runs them all. A rule with status `alias` or
`later` is exempt.

When you add or change a rule:

- add its row to the registry (`scripts/lib/rules.mjs`) and to SPEC appendix A;
- add its negative fixture in the same change;
- if it lives in G0, G2 or G3, make sure a planted one-line break in its code makes the suite fail (`cm mutate`);
- if it moves a fault in the blind-spot catalogue from `missed` to caught, update the catalogue in the same change.

A gate that says yes to broken work is the most valuable report this project can get. Open an issue with the
smallest input that reproduces it (smaller beats realistic), the command, its full output and exit code, and the rule
that should have fired.

## 3. The engine stays brand-neutral

No client, brand, product or people names, no private paths and no real conversations in this repository. Examples
use the fictional makerspace desk and addresses on `example.org`, `example.net` or `example.com`. Names of other
open-source projects belong only in `docs/research/`, `docs/CREDITS.md`, `docs/GENUI-SYNTHESIS.md` and `NOTICE`. We
reuse ideas, never code.

**What we cite (D-129, decided by the owner).** The project cites only books and scientific or research articles.
Standards documents (W3C, NIST, ISO and the like) are formal publications and may be cited too. An idea met in a
repository, a course or other teaching material is rewritten and reinterpreted in our own words and is not credited:
a repository is never given as a source. When the same idea is in a book or an article, cite that. Licence notices for
the runtime's own dependencies stay in `NOTICE`: that is licence compliance, not a citation. The credit pages
(`docs/CREDITS.md`, `docs/GENUI-SYNTHESIS.md`, the research summaries in `docs/research/`) follow this rule.

`cm release-check` enforces most of this. Run it before every pull request, with a ban file that lives outside the
repository.

## Practical workflow

```bash
npm run setup                       # npm ci here and in runtime/template (the G4 tests need the template installed)
node bin/cm.mjs setup-check
npm test                            # the same as: node --test 'fixtures/**/*.test.mjs'
(cd runtime/template && npx vitest run)
node bin/cm.mjs verify --bot examples/makerspace
node bin/cm.mjs verify --bot examples/makerspace-broken
node bin/cm.mjs release-check --ban-file <path outside the repository>
```

Expected results: setup-check passes; the engine tests pass (without `npm run setup`, the G4 tests are skipped with a
message that names it; in CI a missing install fails instead); the template tests pass; the makerspace exits 0 with status `concept-ready`; the
twin exits 1 with exactly the 18 faults of its `FAULTS.json`; release-check exits 0. The makerspace verify needs its
generated app installed once (README, installation step 4).

Some notes:

- Pass test globs in quotes. Node 24 reads a positional argument to `--test` as a file or a glob, never a directory.
- The runtime template has its own tests: `cd runtime/template && npm ci && npx vitest run`.
- Never edit `derived/` or `app/generated/` by hand. Change the lock or the engine, then derive and generate again.
- A change to `conversation-lock.schema.json` must keep the makerspace lock and every fixture lock valid. The schema
  changes additively within a major version.
- Keep the gates pure: no network, no clock, no randomness, no child process in G0 to G3, and no `Intl` collation or
  `localeCompare`. Text handling goes through `scripts/lib/text.mjs` and the text profiles.

## Writing style

Plain English, short sentences, no hype. A finding says what is wrong and what must hold instead, never whose fault
it is. Documentation names the command, the file and the rule id, so a reader can check every claim.

## Reporting bugs and security issues

Bugs: open an issue with the command and its full output. The finding format is made to be pasted. Security: see
[SECURITY.md](SECURITY.md). Never put secrets, private bot content or real conversations in an issue.
