# Regenerate: {{BOT_TITLE}}

| Path | Regenerable | How |
|---|---|---|
| `conversation-lock.json` | **NOT REGENERABLE** | Owner decisions and drafting. Back it up; `.lock-history/` keeps each frozen version. |
| `capture/interview.json` | **NOT REGENERABLE** | The owner's answers. Back it up. |
| `sources/` | Only while the originals exist | `cm capture --bot {{BOT}} --from <kind>:<path>` |
| `capture/candidates.json`, `gaps.json`, `INTERVIEW.md`, `lock-skeleton.json` | yes | `cm capture` |
| `derived/` | yes | `cm derive --bot {{BOT}}` |
| `app/` | yes | `cm generate --bot {{BOT}}`, then `npm ci` in `app/` |
| `transcripts/` (recorded) | no | Recorded from the running bot; never rewritten. |
| `scenarios/` | no | Written by hand before the flows they test. |
| `GATE-BLIND-SPOTS.md` | yes | `cm rules --blind-spots --bot {{BOT}}` |
| `.report/` | yes | Any gate run. |
