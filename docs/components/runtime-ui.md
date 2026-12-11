# Runtime: widgets and the conversation view (PLAN step 15)

Files: `runtime/template/components/widgets/*.tsx`, `runtime/template/components/thread/Thread.tsx`,
`runtime/template/app/{layout,page}.tsx`, `runtime/template/app/globals.css`.

## What it does

One renderer per component kind (`kinds.tsx`); `ComponentSlot` maps a show tool part's state to a phase (a neutral
skeleton while input streams; the widget from the server's output; nothing for an error or a denial). Widgets draw only
from output props, with lock labels and an accessible name; actions are buttons that post to `/api/gesture` and then send
the afterGesture request. Text is folded at render and shown as plain text (no markdown, no links). Neutral, system-font
styling with visible focus, dark mode and reduced motion.

The view sends only the newest message (SPEC 16.2). Accessibility (M3-EVAL E3-14): the log is not a live region; one
polite status line announces the newest finished assistant message (`announcement()`); each utterance and the
document carry their language (message metadata `lang`, `<html lang>` from the default language); an inline card the
lock calls a dialog renders as a labelled region; read-back rows have human labels (`rowLabel()`) and numbers render;
an error or a refused gesture shows a visible alert with a retry, and the refused widget stays usable. The selector
shows language names. Names were changed from the first version (`chassis/Chat`, `WidgetPart`, `registry`, `Bubble`)
so the template does not mirror the reference runtime's layout (E3-15).

## 1.7.0 (D-325)

A card whose decision moved on: `supersededBy(messages)` (Thread.tsx) maps an earlier widget to the newest later widget of
the same component id when the earlier one carries a `commit`, `select` or `dismiss` action and the newer one
`offersDecision` (types.ts: a deciding action, and an item to pick on a choice list or option chips). The retired card
is rendered with `retired`: `deadAction` disables only the buttons of deciding actions (and the contact and name inputs and
the summary and quote tick boxes that feed them), so a `navigate` link-out or item ask on the same card stays live and the content stays in the
accessibility tree (no `inert`, which would hide it from assistive technology). When the lock has the approved line
`label.superseded` for the older card's language (the page passes it per language, or nothing), a plain note follows the
card, linking to the newer card (`#w-<instanceId>`, which carries `tabindex=-1` only then, so the jump lands on a
focusable target, never in a disabled card). The note is not `aria-live`. The fade is CSS and runs only under
`prefers-reduced-motion: no-preference`. Same component id only, used or not; link-outs, `navigate` and item asks never
trigger it. Client only: it hides actions the server could still accept; authority is unchanged, and the server refuses
any stale token (SPEC 14.5). `phaseOf(state, status)` returns `none` for a pending state (input or approval) when
the status is `ready` or `error`; Thread passes the live status only to the newest message, earlier ones are judged as
`ready`. Tests: `tests/app/superseded.test.tsx` (useChat mocked); lock side: CM-LOCK-048
judges `label.superseded`.

## Inputs

UI messages.

## Outputs

React elements.

## Rule ids

CM-UI-010 (accessible name and labels, as G3 checks the payload).

## Tests

`runtime/template/tests/app/widgets.test.tsx` (accessibility block for E3-14).

## 1.4.0 (PLAN step 34)

`components/widgets/Cards.tsx` renders the six record-fed kinds: images are lock image links with their alt,
`referrerPolicy="no-referrer"` and `loading="lazy"`; dates and times are `<time dateTime>`; a done state is text as well
as a mark; a link-out is a button whose gesture answer carries the URL, opened with `noopener,noreferrer`. The confirm
card quotes a `quote` prop and opens a one-field input for an action that needs a typed value (the named feedback send);
the hand-off card shows the brief, the AI summary under its label with a tick the user may clear, unticked quote offers
and an optional contact field. `next.config.mjs` sets the content security policy from the lock's image hosts. Tests:
`tests/app/widgets.test.tsx`, `tests/app/cards.test.ts`.
