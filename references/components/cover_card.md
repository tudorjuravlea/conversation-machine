# `cover_card` (SPEC 14.1, 1.4.0)

An item with an image, a title, a description and tags.

- **Fed by:** one `cover` record (`components[].records`, SPEC 6.4.27). The model picks a record id through the show tool's
  `selected` enum and never writes the record's content.
- **Props:** `image` ({ url, alt }), `title`, `description`, `tags` (at most 6, each at most 24 characters), `lead?` (model). Every prop except the model's `lead` is lock or session data, resolved on the server
  (`scripts/lib/cards.mjs`); G3 recomputes it (CM-UI-019).
- **Actions:** optional `open_link` (`navigate`, gesture) and optional `ask`.
- **Accessibility:** role `region`; the image alt comes from the lock; tags are a list with an accessible name.
- **Caps:** `max_bytes` at most 4096.
- **Images and links:** an image is only ever a `links` entry of kind `image`, shown with its lock `alt` (CM-LOCK-036,
  CM-UI-020); a link-out is a gesture with a token, never a URL the model writes (CM-UI-021).

The image must be a `links` entry of kind `image`; the model only picks the record id.
