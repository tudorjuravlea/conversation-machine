# Decisions: {{BOT_TITLE}}

The bot's decision ledger, mirrored by the lock's `decisions[]`. One entry per decision: id, date, scope, the
decision, its status (approved, provisional, deprecated, withdrawn) and who made it (owner or agent). Every major
change to the lock needs an entry (SPEC 6.2). An agent decision stays provisional until the owner approves it.
