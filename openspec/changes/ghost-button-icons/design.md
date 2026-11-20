## Context

Read on `main` (4908ace8). `Button` (`packages/design-system/src/Button.tsx`) takes `icon` (leading) and, since #501, `trailingIcon`. The frontend `Button` (`packages/frontend/src/ui/index.tsx:100-104`) maps its variant `link` to the design-system `ghost`, so a frontend `variant="link"` button is a ghost button too. Ghost `IconButton`s are not in scope: they are an icon already.

## Decision (the designer, 20 Nov 2026)

> "Ghost-кнопка завжди з іконкою зліва (правило тепер в описі Button). Test connection `plug-zap`; Show all / Show N more / Show more `chevron-down`; Reset `rotate-ccw`; Clear і Cancel у FileDrop `x`; Change `pencil`; Restore `undo-2`; Show query `code`; Run now `play`; Send test `send`. Нові іконки у Figma: `plug-zap`, `rotate-ccw`."

*Rejected:* an optional icon with a lint (the rule is the designer's and is cheap to enforce in the type); a trailing icon (a trailing icon is for a button that opens a menu).

## The ghost Buttons found, and where each stands

| Designer's label | Icon | File:line (main) | State today |
|---|---|---|---|
| Test connection | `plug-zap` (new) | `packages/frontend/src/screens/Sources.tsx:495` (`variant="link"`, label "Testing..." while busy); story `packages/storybook/stories/Dialog.stories.tsx:93` | no icon |
| Show all / Show fewer (data note of a table or chart) | `chevron-down` | `packages/design-system/src/DataNote.tsx:16` (one component; the labels come from `packages/frontend/src/canvas/data-widgets.ts:66,89,187`) | no icon |
| Show all (N) / Show fewer (History) | `chevron-down` | `packages/frontend/src/canvas/history.tsx:179` | no icon |
| Reset | `rotate-ccw` (new) | `packages/design-system/src/FilterBar.tsx:21` | no icon |
| Clear (filter popover) | `x` | `packages/design-system/src/FilterMultiSelect.tsx:114`; story `packages/storybook/stories/Filter.stories.tsx:82` | no icon |
| Cancel (running export, Query tab) | `x` | `packages/frontend/src/canvas/query-tab.tsx:276` | no icon |
| Change | `pencil` | `packages/frontend/src/canvas/query-tab.tsx:118` | no icon |
| Show query | `code` | `packages/design-system/src/ShowQuery.tsx:23` | done |
| Run now | `play` | `packages/design-system/src/AlertsPanel.tsx:114` | done (`PlayIcon`) |
| Send test | `send` | `packages/design-system/src/AlertsPanel.tsx:117`; `packages/frontend/src/screens/report-dialog.tsx:275` | done (`SendIcon`) |
| Restore / undo-2 | `undo-2` | no "Restore" button exists; the History Undo is `packages/frontend/src/canvas/history.tsx:146` | done (`UndoIcon` = Lucide `undo-2`) |

Also ghost and already with an icon (no change): `AlertsPanel.tsx:99` Back (`chevron-left`), `CopyButton` (copy), `report-dialog.tsx:272` "Preview email" (`PlayIcon`), `query-tab.tsx:313` "Show full query" (a `chevron-down` that flips), `new-dashboard.tsx:31` (a spinner while it loads).

## Gesture of `rotate-ccw`

The designer gave an icon, not a motion. The natural one is the reverse of the Retry spin: `RotateCw` in `WidgetShell` already makes one clockwise turn (`pl-gesture-spin`, class `pl-gesture--rotate`); Reset ("go back") turns once the other way (`pl-gesture-spin-back`, `rotate(-360deg)`, class `pl-gesture--rotate-ccw`). Same duration, easing, hover-only, disabled and reduced-motion rules as the other gestures. *Rejected:* `tilt-back` (it is Undo's, and Reset is not Undo); a shake (no gesture in the system shakes). `plug-zap` gets no gesture: the designer named none, and a second `chevron` or `fly`-like motion on a footer button would add noise; the owner may ask for one.

## Open: not in the designer's list

1. **FileDrop's Cancel** (`packages/design-system/src/FileDrop.tsx:128-136`, while uploading) is a *secondary* `s` Button, not ghost, so the rule does not reach it; the designer's "Cancel у FileDrop `x`" may mean it. And FileDrop has no "Clear". The ghost "Clear" is the filter popover's (`FilterMultiSelect.tsx:114`), and the ghost "Cancel" is the export's (`query-tab.tsx:276`). *Proposal:* both of those get `x` (in this change); FileDrop's Cancel stays secondary and unchanged until the designer says she meant to give it an `x` too (a one-line follow-up).
2. **"Show N more" and "Show more"** do not exist in the code (grep of `packages/*/src`); the only "show more" actions are "Show all" and "Show fewer". *Proposal:* "Show fewer" and "Show less" take the same `chevron-down` (the DataNote one always; History's too), and the Query tab's local `ChevronDown` that flips when open stays. If the designer wants a `chevron-up` for the open state, it is a `DataNote` prop (`open`) later.
3. **"Restore"** has no button (only a history text "Restored an earlier version"). `undo-2` is already `UndoIcon` on History's Undo. *Proposal:* nothing to do; when a Restore button comes, it takes `UndoIcon`.
4. **`Menu trigger="text"`** (`packages/design-system/src/Menu.tsx:189`) is a raw `button` with the ghost classes, a text and a trailing chevron, no leading icon; it is not a `Button`, so the type rule does not reach it. *Proposal:* no icon (the chevron is its mark, as for the avatar).
5. **Where the Button rule shows in existing tests and stories:** `packages/design-system/test/controls.test.tsx` and others render `<Button variant="ghost">Go</Button>`; the type rule makes them fail to compile, so they get an icon.
