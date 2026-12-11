# `calendar_card` (SPEC 14.1, 1.4.0)

Upcoming events.

- **Fed by:** `event` records (all the instance lists) or a read tool's output (`components[].records`, SPEC 6.4.27). The model picks a record id through the show tool's
  `selected` enum (a calendar takes no selector: it shows every record it lists) and never writes the record's content.
- **Props:** `events` ([{ id, title, date, start?, end?, where: { kind, label, link_id? } }], at most 12), `lead?` (model). Every prop except the model's `lead` is lock or session data, resolved on the server
  (`scripts/lib/cards.mjs`); G3 recomputes it (CM-UI-019).
- **Actions:** `open_link` on an online event (gesture); schema 1.6.0: an optional item ask (`ask`, `gesture: false`, a label holding `{item}` once), one button per event that sends the label with the event's title as the visitor's message (`docs/components/carousel.md`).
- **Accessibility:** role `list`; each date in a `<time datetime>` element with the canonical value; place and online stated in words.
- **Caps:** 12 events, `max_bytes` at most 8192.
- **Images and links:** an image is only ever a `links` entry of kind `image`, shown with its lock `alt` (CM-LOCK-036,
  CM-UI-020); a link-out is a gesture with a token, never a URL the model writes (CM-UI-021).

Dates and times come from facts of value type `date` and `time` (CM-LOCK-038); events are ordered by date, then start, then id (CM-UI-022). A fact out of force leaves its field out.
