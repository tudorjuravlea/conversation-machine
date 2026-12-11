# `kanban_card` (SPEC 14.1, 1.4.0)

A read-only board: a programme calendar or a task list.

- **Fed by:** one `board` record or a read tool's output (`components[].records`, SPEC 6.4.27). The model picks a record id through the show tool's
  `selected` enum and never writes the record's content.
- **Props:** `columns` ([{ id, title, cards: [{ id, title, date?, owner_role? }] }], at most 6 columns and 10 cards a column). Every prop except the model's `lead` is lock or session data, resolved on the server
  (`scripts/lib/cards.mjs`); G3 recomputes it (CM-UI-019).
- **Actions:** none: read-only in v1 (no drag and drop, no reordering; editing is operator mode, SPEC 30).
- **Accessibility:** role `region`; each column is a list named by its title; reading order is column by column.
- **Caps:** 6 columns, 10 cards a column, total at most `max_items`, `max_bytes` at most 16384.
- **Images and links:** an image is only ever a `links` entry of kind `image`, shown with its lock `alt` (CM-LOCK-036,
  CM-UI-020); a link-out is a gesture with a token, never a URL the model writes (CM-UI-021).

`owner_role` is a role, never a person's name. A kanban card with any action fails CM-LOCK-037 and CM-UI-022.
