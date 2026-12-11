# Brand theme (PLAN step 60, D-306)

Files: `scripts/lib/generate.mjs` (`loadTheme`, `appFiles`), `scripts/generate.mjs`, `scripts/derive.mjs`
(CM-DERIVE-004), `runtime/template/app/layout.tsx`, `runtime/template/app/globals.css`. Tests:
`fixtures/generate/theme.test.mjs`, `runtime/template/tests/app/theme.test.ts`. Mutations:
`fixtures/generate/theme.mutations.mjs`. PLAN step 64 (D-323) added the letters rule below.

## What it does

A bot can draw its chat page in its own brand without any brand code in the engine. The bot folder holds an optional
`theme/` folder:

```
<bot>/theme/
  theme.css              required when theme/ exists
  fonts/                 optional
    <name>.woff2         web fonts
    <name>.woff
    <name>.txt           the fonts' licence texts (an open font licence must ship with its fonts)
```

`cm generate --bot <dir>` copies these files, with the same relative names, to `app/public/theme/`, and the app serves
them at `/theme/theme.css` and `/theme/fonts/<name>`. They are generated files: `generated/app-manifest.json` lists each
with its sha256, like every other file, so `cm derive --check` (CM-DERIVE-004, and so `cm verify`) reports an edited
copy in `app/`, or a changed `theme/` that was not generated again, as drift.

With a theme, the manifest also says `"theme": true`. `app/layout.tsx` reads that one flag and only then adds
`<link rel="stylesheet" href="/theme/theme.css">` to the document head. The link comes after the stylesheet of
`app/globals.css`, so a rule in `theme.css` wins over the template rule of the same specificity: the theme restyles,
it never replaces the page. Without a `theme/` folder nothing changes: no `public/` folder, no `theme` key in the
manifest, no link, and the app is byte for byte what it was before this step. In the engine's template folder (the
template tests) there is no theme either.

## What a theme sets

The template draws everything from custom properties on `:root` (`app/globals.css`). A theme sets these, and in most
cases nothing else:

| Property | Default | What it styles |
|---|---|---|
| `--bg` | `#f6f6f4` | Page background, the assistant's bubbles |
| `--panel` | `#ffffff` | The chat column, cards, buttons, the input |
| `--ink` | `#1d1d1b` | Text |
| `--muted` | `#5d5d58` | Secondary text: meta lines, labels, notes |
| `--line` | `#d9d9d4` | Borders and dividers |
| `--accent` | `#2f5d8a` | Primary buttons, the send button, focus rings |
| `--accent-ink` | `#ffffff` | Text on the accent |
| `--user` | `#e8eef4` | The user's bubbles |
| `--radius` | `10px` | Bubbles and cards |
| `--radius-control` | `8px` | Buttons, the input, card images |
| `--card-border` | `1px solid var(--line)` | The border of every card (`.widget`) |
| `--font-body` | `system-ui, -apple-system, "Segoe UI", sans-serif` | All text |
| `--font-heading` | `var(--font-body)` | The page title and card titles |

`globals.css` sets darker values of the colour properties under `@media (prefers-color-scheme: dark)`. A theme rule
on `:root` outside a media query overrides both the light and the dark values; a theme that wants its own dark colours
sets them in its own `@media (prefers-color-scheme: dark) { :root { ... } }` block, after its light block. Keep text
contrast at 4.5:1 or more against the backgrounds it sits on, and `--accent-ink` against `--accent`.

An example:

```css
@font-face {
  font-family: 'Brand Sans';
  src: url(fonts/brand-sans.woff2) format('woff2'), url(fonts/brand-sans.woff) format('woff');
  font-display: swap;
}
:root {
  --accent: #6a2c91; --accent-ink: #ffffff; --user: #f1eaf6;
  --radius: 4px; --radius-control: 4px; --card-border: 2px solid var(--accent);
  --font-body: 'Brand Sans', system-ui, sans-serif;
}
```

A theme may also add rules for the template's class names (`.chat`, `.bar`, `.bubble`, `.widget`, `.composer` and so
on), but those names are not a contract: they can change with the template. The custom properties above are the
contract.

## What is refused

`cm generate` (and `cm derive --check`) stops with exit 2 and names the file and the reason when the theme breaks a
rule. Nothing is written.

- Any file other than `theme/theme.css` and `theme/fonts/*.woff2`, `*.woff` and `*.txt`, any other folder, a folder
  inside `fonts/`, an upper-case extension, or a file name that does not start with a letter or digit. Operating-system
  metadata (`.DS_Store` and the like) is skipped, never copied.
- A `theme/` folder with no `theme.css`.
- A symbolic link: `theme/` itself, `theme/fonts/`, or any file.
- A file over 1 MiB (1 048 576 bytes).
- A `.woff2` file that does not start with `wOF2`, or a `.woff` file that does not start with `wOFF`.
- In `theme.css`: a `url(...)` that is not `fonts/<name>.woff2` or `fonts/<name>.woff` (an optional `./` in front)
  naming a font present in `theme/fonts/` (so no `http:`, `https:`, `data:`, `//`, `..`, absolute path, image or
  licence file); a `url(` that does not close; an `@import`; an `image-set()` or `src()`; any backslash (a CSS escape can
  spell `url(` without the letters). Comments are judged too.
- In `theme.css`, anything that changes the letters of approved text or adds words (PLAN step 64, D-323). Approved
  content must reach the user as approved; the display fold of CM-LOCK-010 is the only change allowed, and a theme
  restyles, it does not rewrite.
  - `text-transform` with any value other than `none` (`uppercase`, `lowercase`, `capitalize`, `full-width`, and also
    `inherit`, `initial` or a `var()`, which cannot be shown to be `none`). `!important` after `none` is fine.
  - `content` with any value other than `none`, `normal` or an empty string (`""` or `''`, as used to draw a shape
    on a pseudo-element). A string adds words. So do `attr()` (it copies an attribute the page holds), `counter()` and
    `counters()` (they add numbers), and `open-quote` or `close-quote`. A one-space string (`content: " "`) and
    `content: "" / ""` (empty alternative text) are refused too: only the three forms above pass.
  - Any other quoted string, with one rule: a quoted string is allowed only as a font name or a tag, that is in
    `font-family`, `font`, a `--font-*` custom property (the exact prefix `--font-`; `--fontish` is refused), inside
    `@font-face`, and in `font-feature-settings`, `font-variation-settings` (OpenType tags, axes) and
    `grid-template-areas` (area names, never drawn). A `var(--font...)` is read only in `font-family`, `font` and another
    `--font-*` property, because it would carry a font string into a property that draws it. An `@property` with a string
    `syntax` is refused (a string outside those places). So `quotes`, `list-style` and `list-style-type`
    strings, `text-overflow`, `hyphenate-character`, `text-emphasis` and the like are refused without a list of them. `list-style-type` keywords (`upper-roman`, `decimal`) add
    numbering, not words, and are allowed.
    `quotes` other than `none` or `auto` is refused as well (the template draws `<q>`, whose marks come from it).
  - `-webkit-text-security` other than `none` (it replaces every letter), `unicode-bidi: bidi-override` and
    `isolate-override` (they reverse the letters), and `@counter-style` (marker text).
  - The check reads declarations only: a name in a selector (`.content:hover`, `#content::before`) or in an `@supports`
    condition is not a declaration and passes. It tokenizes the raw text, so letter case, white space, a comment between
    the name and the colon, a `/*` inside a string and a string cut by a line break cannot hide a declaration. A comment
    that merely mentions a property is not a declaration and passes. A custom property such as `--text-transform` is
    not the property. CSS escapes are refused earlier, so `\74 ext-transform` cannot get past it.
  - Not covered (declared blind spot 22, `docs/BLIND-SPOTS.md`): the theme's own fonts are trusted as supplied (a font
    can map a letter to another glyph or draw a word through a ligature, and only its first bytes are checked);
    small capitals through `font-variant`, `font-variant-caps`, `font-feature-settings` or the `font` shorthand (they
    change how a letter is drawn, not which letter); and hiding approved text (`font-size: 0`, a transparent colour,
    `display: none`, `visibility: hidden`, an off-screen position). These are known gaps, not decisions.

The template's own CSS holds to the same rule: `app/globals.css` has no `text-transform` (the read-back labels are
capitalised once, by `rowLabel` in `components/widgets/types.ts`), and `tests/app/theme.test.ts` fails if one comes back in
any `.css` file of the template.

The content security policy (`runtime/template/next.config.mjs`) is the second layer and is unchanged: `style-src`
and `font-src` allow this app only, so a theme cannot load a style or a font from anywhere else even if a check above
missed it. The theme files are served by the app itself, so they work under that policy as it is.

## Inputs

A bot folder whose lock passes G0, with an optional `theme/` folder.

## Outputs

`app/public/theme/` and the manifest's `theme` flag and file rows; exit 0, or 2 for a refused theme.

## Rule ids

CM-DERIVE-004 (drift of the theme files in `app/`).
