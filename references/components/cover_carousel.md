# `cover_carousel` (SPEC 14.1, schema 1.6.0)

Several items as a horizontal, swipeable row of cover cards.

- **Fed by:** the instance's `cover` records (`components[].records`, at most 12; SPEC 6.4.27). The show tool's
  `selected` is optional: a list of the instance's record ids (a subset, shown in that order, no id twice); left out,
  every record shows. The model never writes the records' content.
- **Props:** `items` ([{ id, image: { url, alt }, title, description, tags, link_id? }], at most 12), `nav_labels`
  ({ previous, next }, from `label.previous` and `label.next`), `lead?` (model). Every prop except the model's `lead`
  is lock data resolved on the server (`scripts/lib/cards.mjs`); G3 recomputes it (CM-UI-019).
- **Actions:** optional `open_link` (`navigate`, gesture, no `link_ref`): opens the `link` of an item shown. Optional
  item ask (`ask`, `gesture: false`): its label holds `{item}` once; each card's button shows the label with the
  item's title and sends it as the visitor's message.
- **Accessibility:** role `region` named by `a11y.label_ref`; each card a group named by its title; previous and next
  buttons for keyboard and mouse; images with their lock alt.
- **Caps:** 12 items, `max_bytes` at most 16384.
- **Images and links:** an image is only ever a `links` entry of kind `image`, shown with its lock `alt` (CM-LOCK-036,
  CM-UI-020); a link-out is a gesture with a token, never a URL the model writes (CM-UI-021).

Lock shape and the item ask: `docs/components/carousel.md`.
