# `community_card` (SPEC 14.1, 1.4.0)

A community the user can join.

- **Fed by:** one `community` record (`components[].records`, SPEC 6.4.27). The model picks a record id through the show tool's
  `selected` enum and never writes the record's content.
- **Props:** `name`, `description`, `member_count?` ({ display, canonical } from a public number fact), `image?`, `join` ({ label }). Every prop except the model's `lead` is lock or session data, resolved on the server
  (`scripts/lib/cards.mjs`); G3 recomputes it (CM-UI-019).
- **Actions:** `join` (`navigate`, `gesture: true`); nothing opens on render, and the client opens the URL the gesture returns with `noopener` and `noreferrer`.
- **Accessibility:** role `region`; the join label names the community.
- **Caps:** `max_bytes` at most 4096.
- **Images and links:** an image is only ever a `links` entry of kind `image`, shown with its lock `alt` (CM-LOCK-036,
  CM-UI-020); a link-out is a gesture with a token, never a URL the model writes (CM-UI-021).

Joining is not a commitment: the user leaves for the community's own page. The member count is a licensed fact, never model text (CM-UI-019).
