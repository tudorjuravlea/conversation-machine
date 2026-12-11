# `profile_card` (SPEC 14.1, 1.4.0)

A person: a host, a guide, a contact.

- **Fed by:** one `person` record (`components[].records`, SPEC 6.4.27). The model picks a record id through the show tool's
  `selected` enum and never writes the record's content.
- **Props:** `name`, `role`, `photo?` ({ url, alt } from an image link), `bio`, `links` ([{ id, label }], at most 4), `lead?` (model, figure-free). Every prop except the model's `lead` is lock or session data, resolved on the server
  (`scripts/lib/cards.mjs`); G3 recomputes it (CM-UI-019).
- **Actions:** `open_link` (`navigate`, `gesture: true`); the server resolves the URL from the link id.
- **Accessibility:** role `region`; the name is the heading; the photo always has its lock alt and never carries meaning alone.
- **Caps:** `max_bytes` at most 4096.
- **Images and links:** an image is only ever a `links` entry of kind `image`, shown with its lock `alt` (CM-LOCK-036,
  CM-UI-020); a link-out is a gesture with a token, never a URL the model writes (CM-UI-021).

A real person appears only with `consent_decision` naming an approved owner decision (CM-LOCK-038). Write the bio without figures; a card never states a count, price or date from record text.
