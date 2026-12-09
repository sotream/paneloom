## Why

Issue #921 (the designer's bug report on Version history) names five problems: a long text in a Version history row is cut on one line and its tooltip is cut too, so it cannot be read anywhere; a request made with "Change" is shown with the sentence the app prefilled, not what the person typed; the "Close" tooltip opens by itself when the dialog opens, because the dialog moves focus there; and "Collapse Ask AI" always looks pressed.

It also records a decision: the text of a Version history row takes up to two lines. This replaces the one-line rule of 21 Nov (`version-history-list`, decision 4 and "Version row", which rejected two lines).

## What Changes

- `dialog-notice`, "Version row" (MODIFIED): the text takes up to two lines, then "…"; the row grows with it (44 px for one line); the meta and "Restore" stay on the first line; the tooltip shows the full text when it is still cut. The text is the person's own words for a request (see below).
- `dialog-notice`, "The list dialog" (MODIFIED): the phone scenario no longer says every row keeps one line; the initial focus on "Close" does not open its tooltip.
- `tooltip`, "Tooltip" (MODIFIED): a long text wraps, everywhere (the 240 px width stays, the height grows, the 24 px is a minimum); a tooltip opens on hover and on focus the person moved (Tab, arrows), not on focus a script moved.
- `tooltip` (ADDED): "A dialog’s focus moves do not open a tooltip", for the focus on open and the focus returned on close.
- `widget-inspector`, "The history text of an AI refine" (MODIFIED): the quoted request is what the person typed, without the sentence that "Change" prefilled. Version history uses the same text.
- `chat-panel` (ADDED): "The collapse button has no fill at rest".

## Capabilities

### Modified Capabilities

- `dialog-notice`: "Version row", "The list dialog".
- `tooltip`: "Tooltip"; ADDED "A dialog’s focus moves do not open a tooltip".
- `widget-inspector`: "The history text of an AI refine".
- `chat-panel`: ADDED "The collapse button has no fill at rest".

## Archive order

If `copy-button-errors` or `report-dialog-kpi-dashboards` is still open and modifies the same `dialog-notice` requirements when this is archived, merge their text first: this change copies the current text of "Version row" and "The list dialog" in full.

## Impact

`packages/design-system` (`Tooltip.tsx` and its CSS, `VersionRow`, `Dialog`, the Ask AI header button in `Chat.tsx`, stories), `packages/frontend` (the `history.aiEdit` text in `messages.ts` and its callers, the version list text, `canvas/query-tab.tsx` where the prefix is built), `docs/ui.md`, `docs/design-system.md`, `CHANGELOG.md`. No API, store, migration or prompt change: the stored request still holds the full sentence the AI received.
