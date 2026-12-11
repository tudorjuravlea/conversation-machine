# Security

What the engine reads, what it writes, which commands reach the network, and what stays on disk. Each statement names
the file behind it, so you can check it before you install.

## Supported versions and reporting

- **Supported versions:** the latest release only. Older releases get no fixes.
- **Reporting:** report a vulnerability privately, through GitHub private vulnerability reporting on this repository.
  Never report one in a public issue or pull request.
- **No secrets in issues:** never put tokens, credentials, a private bot's lock or sources, or real conversations in an
  issue, a pull request or a report. Reproduce with the fictional makerspace bot instead.

A gate that passes broken work is a correctness bug, not a security issue. Report it as a normal issue (see
CONTRIBUTING.md), unless it lets a bot commit something without a user gesture or leak a personal value. Then report
it privately.

## No telemetry, and where the network is reached

Nothing in the engine sends data anywhere: no analytics, no usage ping, no crash report.

- **The gates never reach the network.** G0 to G3 read only the paths they are given, start no child process, and use
  no clock and no randomness (CONTRACT.md, Invariants).
- **`cm replay`** is the one gate that starts a child process: `vitest run` inside the bot's `app/`. The model there is
  a scripted mock that makes no provider call, and every replay test fails an outbound fetch.
- **`cm verify`** starts the other `cm` commands as child processes and nothing else.
- **`cm capture`** reads local files only. It does not fetch URLs.
- **`npm ci`** at the repository root and in a bot's `app/` is run by you, never by a script. `cm generate` and
  `cm setup-check` print the install command; they do not run it.
- **The generated app** reaches a model provider only when you set `CM_MODEL`. Unset, it uses an offline model and
  makes no model call (`runtime/template/lib/server-deps.ts`).

## What the engine writes, and where

- `cm new-bot` writes the new bot folder and refuses any path that already exists. `cm init` writes the lock draft,
  `capture/interview.json` and `sources/SOURCES.json` in the bot folder and refuses to overwrite.
- `cm capture` writes the snapshot under `sources/` and its working files under `capture/`. It never writes the lock.
- `cm freeze` writes `conversation-lock.json`, `conversation-lock.sha256` and `.lock-history/` in the bot folder.
- `cm derive` writes `derived/`. `cm generate` writes `app/` and keeps `app/node_modules/` and `app/.next/`.
- Every gate writes its report under `<bot>/.report/`. `cm replay` also writes its transcripts there.
- `cm release-check` writes nothing.
- The engine installs no hooks, edits no settings file and registers nothing with an agent harness.

## Secrets in the generated app

The app signs gesture tokens and tool approvals with `CM_TOKEN_SECRET` and `CM_APPROVAL_SECRET`. When they are unset,
it makes random secrets per process, so tokens do not survive a restart. Set both in production, keep them out of the
repository, and rotate them like any other secret. Switch values come from the lock, `app/config/switches.json` and
`CM_SWITCH_<ID>` environment variables, never from a request.

## What stays on disk and can quote your material

- `sources/` is a copy of the content you captured. `capture/` holds the interview record and candidate facts.
- Transcripts hold what users typed and what the bot said. Values in the shapes your lock declares (an e-mail, a phone
  number, a name asked for at a flow step) are redacted before the transcript is stored and before the model sees
  them. A name typed into a free-text complaint is not a declared shape and is not redacted. Transcript digests of
  short personal values can be guessed by dictionary. Both are declared blind spots.
- `.report/` holds gate reports and replay transcripts. A finding can quote text from the lock or a transcript. It is
  sanitised so that a transcript cannot forge a report line.

Keep a private bot's folder, its `.report/` and its transcripts out of any public repository. `examples/*/app/` and
`.report/` are gitignored here.

## The release sweep

`cm release-check --ban-file <path>` sweeps every file git would publish for private terms, credential shapes,
home-directory paths, private paths, third-party project names in the wrong place, file types outside the allowlist
and oversize files (`scripts/release-check.mjs`, SPEC 19.1). The ban file must live outside the repository; a path
inside it is refused. A finding names the file, the line and the line number in the ban file, never the term.
