# Releasing Conversation Machine

`cm release-check` is the executable half of releasing. This file is the human half. Both must be green. A passing
script does not excuse a skipped step here, and no step here excuses a red script.

## The ban file lives outside the repository

Private terms (client, brand, product, people and private project names) are listed in a ban file, one term per
line, with `#` comments allowed. That file **never enters the repository**, not even encoded, hashed or gitignored.

- Keep it in a private folder outside the checkout, and pass it with `--ban-file <path>`.
- A ban-file path that resolves inside the repository tree, directly, through `..` or through a symlink, is refused
  with exit 2.
- Without `--ban-file`, release-check runs only its generic sweep and exits 6. Exit 6 is never a release.
- Findings name the file, the line and the line number in the ban file, never the term, so CI logs do not republish
  the list.
- CI runs the generic sweep only and requires exit 6: the ban file never enters CI, not even as a secret (D-047). The
  private-term sweep, with your ban file, runs on your machine before every push.

## The public history starts from a fresh root commit

The private working repository has history that predates the redactions: earlier wording of decisions, research
notes and commit metadata. `cm release-check` reads the tree, never the history, so it cannot see any of that.

The public repository therefore starts from **one fresh root commit** made from a clean, checked tree. Never push the
private history, and never rewrite it into the public repository. Concretely:

1. Make a fresh clone of the private repository at the commit to release.
2. Run every check below in that clone.
3. Copy the tracked files into a new, empty folder (no `.git`, no `private/`, no ignored files) and run `git init`
   there.
4. Commit once, with neutral author details that you choose for the public project.
5. Run `cm release-check --ban-file <path>` again in the new repository, then push that repository.

Later releases are ordinary commits on top of that root. Each one must pass the same checks before it is pushed.

## Before tagging

1. **Clean checkout.** Release from a fresh clone or worktree, never from a working tree with uncommitted or untracked
   files. Local scratch files are exactly what leaks.
2. **Gates green.** In that checkout:

   ```bash
   npm ci
   node bin/cm.mjs setup-check
   node --test 'fixtures/**/*.test.mjs'
   node bin/cm.mjs negatives
   node bin/cm.mjs mutate
   node bin/cm.mjs contract-guard
   node bin/cm.mjs generate --bot examples/makerspace
   (cd examples/makerspace/app && npm ci)
   node bin/cm.mjs verify --bot examples/makerspace
   node bin/cm.mjs verify --bot examples/makerspace-broken
   node bin/cm.mjs release-check --ban-file <path outside the repository>
   ```

   Every command exits 0, except the broken twin, which exits 1 with exactly the 18 faults of its `FAULTS.json`.
3. **Follow the guided tour.** Run GUIDE.md by hand in the fresh checkout. Every quoted output must reproduce.
4. **Version and changelog together.** One commit bumps `package.json` and writes the `CHANGELOG.md` entry: what
   changed, why, and the compatibility impact on locks, transcripts and the CLI. The git tag matches the version
   exactly. Never tag first and document later.
5. **Template pins are old enough.** Every dependency the runtime template pins must be at least two weeks old on the
   release date (SPEC 16.1). A newer pin waits for the next release.

## Before announcing

6. **Install from the public location.** Clone from the public repository, not your local checkout, and run the quick
   start and one full verify of the practice bot in that clone.
7. **Demo with the practice bot only.** Walkthroughs, screenshots and examples use the fictional makerspace desk.
   Never use a private bot's content, even cropped or anonymised.

## Repository settings

8. **Private vulnerability reporting** on, and **branch protection** on the default branch: pull requests only,
   checks must pass before merge.
9. **CI** runs on every pull request, on Linux with Node 24, with least-privilege permissions
   (`permissions: contents: read`, `.github/workflows/ci.yml`): setup-check, contract-guard, release-check's
   generic sweep (exit 6; no ban file and no secret ever enters CI, D-047), the engine tests, the runtime template
   tests, negatives, mutations, the makerspace verify and the twin verify (exit 1, 18 errors). CI never calls a live
   model. The private-term sweep is yours to run locally before every push.
