# `checklist_card` (SPEC 14.1, 1.4.0)

Steps, or who something is for and who it is not for.

- **Fed by:** one `checklist` record (`components[].records`, SPEC 6.4.27). The model picks a record id through the show tool's
  `selected` enum and never writes the record's content.
- **Props:** `title`, `variant` (`steps` or `for_not_for`), `items` ([{ id, text, group?, done? }], at most 12), `group_labels` (approved content `label.for`, `label.not_for`), `state_labels` (`label.done`, `label.todo`). Every prop except the model's `lead` is lock or session data, resolved on the server
  (`scripts/lib/cards.mjs`); G3 recomputes it (CM-UI-019).
- **Actions:** none in v1.
- **Accessibility:** role `list`, one list per group with the group label as its name; done is said in words, never by colour alone.
- **Caps:** 12 items, `max_bytes` at most 4096.
- **Images and links:** an image is only ever a `links` entry of kind `image`, shown with its lock `alt` (CM-LOCK-036,
  CM-UI-020); a link-out is a gesture with a token, never a URL the model writes (CM-UI-021).

`done` is computed by the engine from each item's `done_when` on the session's slots (CM-UI-023); a `for_not_for` list shows both groups (CM-UI-022).
