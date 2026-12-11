# release-check

`scripts/release-check.mjs`, rule CM-META-005 (SPEC 19.1, PLAN step 21). Run by hand or in CI before any public push.

```
node scripts/release-check.mjs --ban-file <path outside the repository> [--json]
```

## What it does

Sweeps every file git would publish: tracked files plus untracked files that are not ignored. Ignored files are not
read. It writes nothing.

| Check | Fails when |
|---|---|
| Private terms | a ban-file term appears in a file's text or its path. Matching uses the match fold (NFKC, format characters such as zero-width spaces and soft hyphens removed, case, diacritics, whitespace). Terms of four letters or digits or fewer match whole words only. |
| Secrets | a credential shape appears: tokens from common hosts and key services, private key headers, JWTs, bearer values, quoted `key`, `secret`, `password` or `token` assignments. |
| Home paths | an absolute macOS, Linux or Windows home path appears. |
| Private paths | a file lives under `private/`, or text names a `private/` path (`.gitignore` may list it). |
| Third-party names | a studied project's name or owner appears outside `docs/research/`, `docs/CREDITS.md`, `docs/GENUI-SYNTHESIS.md` and `NOTICE`. Whole words only. |
| Files that must not ship | a `.env` file (not `.env.example`), a file named `banned-terms` or with both `ban` and `list` in its name, a symlink. |
| File types | the extension is not on the allowlist (`.mjs .cjs .js .ts .tsx .json .md .css .html .yml .yaml .svg .png`, plus `.sha256`, `LICENSE`, `NOTICE` and a few dotfiles; `.txt` only under a `sources/` folder, as captured sources; `.sh` only under `scripts/dev/`). A `.png` needs the PNG signature. Any other file holding a NUL byte is reported and still swept as text. |
| Private paths in docs/SPEC.md | the literal private-folder path is allowed only inside section 19.1, SPEC's own allowed exception. |
| Size | one file is over 1 MiB. There is no budget on the whole tree (D-089, replacing D-047's 8 MiB). |

## The ban file

- One term per line. Blank lines and lines starting with `#` are skipped.
- It must live outside the repository. A path that resolves inside the tree, through `..` or a symlink, gitignored or
  not, exits 2. CI writes it from a secret to a temp path outside the checkout.
- A term is never printed, in text or in `--json`. A finding gives the file, the line, and `ban-file line N`, the
  physical line of the term in the ban file. A file whose path contains a term is shown as `<path redacted #N>`.
- Secret and home-path findings do not show the matched value.

## Output and exit codes

Human line: `[ERROR] CM-META-005 — file:line — detail — suggestion`, and one final `RESULT:` line. `--json` prints one
NDJSON record per finding and one `summary` record. Text in findings has control and format characters removed, so a
file name cannot forge a `RESULT:` line.

| Exit | Meaning |
|---|---|
| 0 | passed with a ban file |
| 1 | at least one finding |
| 2 | usage or setup error: unknown flag, ban file missing, empty or inside the tree, not a git tree |
| 6 | no `--ban-file`: the generic sweep found nothing, but the private-term sweep did not run |

2 beats 1, and 1 beats 6. `--root <dir>` sweeps another tree; the tests use it.

## Tests

`node --test fixtures/release/release.test.mjs`. Every test builds a throwaway git tree and a synthetic ban file in
temp folders. Node 24 does not take a directory argument for `--test`; name the file or use a glob.

## Not covered

Git history is not read, so text removed from the tree can still sit in old commits (PLAN step 21 hygiene). Binary
files (`.png` only) are checked by type and signature only. `cm release-check` dispatches to this script.
Commit author names and e-mails are not checked: decide on a fresh root commit before any public push (M1-EVAL E1-09).
