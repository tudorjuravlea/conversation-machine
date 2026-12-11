# CI workflow (PLAN step 24)

Files: `.github/workflows/ci.yml`, `.github/ISSUE_TEMPLATE/gate-gap.yml`, `fixtures/ci/ci.test.mjs`.

## What it does

One job on Linux with Node 24 and a read-only token runs RELEASING.md's gate list on every pull request and every push
to `main`: install (engine and runtime template, `npm ci`), setup-check, contract-guard, release-check's generic sweep
(must exit 6), the engine tests (quoted glob), the runtime template's vitest suite, negatives, mutations, generate and
install the makerspace app, verify the makerspace (exit 0) and the twin (exit 1 with exactly 18 errors). Actions are
pinned to full commit SHAs and the checkout keeps no credentials. No secret, no ban file, no live model call.

## Inputs and outputs

The repository at the pushed commit. A red step fails the check that branch protection requires.

## Rule ids

CM-META-005 (generic sweep only in CI), and every rule the gates it runs own.

## Tests

`fixtures/ci/ci.test.mjs` pins the permissions, the pins, the absence of secrets and ban files, the command list and the
expected exits. Reading: D-047, E-017.
