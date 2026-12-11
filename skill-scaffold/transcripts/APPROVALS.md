# Approvals: {{BOT_TITLE}}

A golden transcript is a `recorded-live` transcript that an owner approved. `transcripts/approvals.json` holds one
record per approval:

```json
{ "approvals": [ { "file": "transcripts/<name>.json", "sha256": "<64 hex of the file>", "origin": "recorded-live",
  "lockHash": "<the lock hash it was recorded under>", "touched": { "content": [], "nodes": [] },
  "approved_by_role": "<a role, never a name>", "date": "YYYY-MM-DD" } ] }
```

`cm verify` checks every record (CM-APPROVE-001): a `replay` or `hand-written` transcript can never be a golden
(ERROR); an edited file, an unknown lock hash, a major change to an id the transcript touches, or a transcript that
no longer passes G2 and G3 revokes the approval (WARN, the golden stops counting). `production-ready` needs at least
one valid golden per flow and per intent.

Only the owner approves. The agent never writes an approval record. Verify cannot prove a person approved anything:
approvals are self-attested, and every verify report says so.
