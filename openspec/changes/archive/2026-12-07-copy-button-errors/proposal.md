## Why

Issue [#902](https://github.com/sotream/paneloom/issues/902) (the designer). When copying fails, `CopyButton` says "Could not copy. Select the text and copy it by hand." It is too long next to a button, and in the Share dialog there is no text to select: the dialog does not show the link, so the advice cannot be followed.

Read on `main` (703efd0f): `packages/design-system/src/CopyButton.tsx` exports `COPY_FAILED` (the long sentence) and shows it in the `role="status"` span `pl-copy__status` (`caption`, `text-muted`); `share-dialog.tsx` renders `<CopyButton label="Copy link" getText={() => dashboardLink(target.id)} />` in the footer `start` slot; `dialog-notice` "The share dialog" and `access-screens` "Copy link" say nothing about a failed copy.

## What Changes

1. `CopyButton`: the text after a failed copy is "Couldn’t copy", `caption` / `status-error`. It stays until the next click, as now.
2. Share, dashboard only: when "Copy link" fails, above the footer the sentence "Couldn’t copy. Select the link and copy it by hand." (`label` / `status-error`) and under it a read-only `TextField` holding the link, selected. No text next to the button there.
3. The two dashboard menu items "Copy link" and "Copy for AI" (`frontend/src/copy.ts`) say "Couldn’t copy" instead of "Could not copy" for a moment. The Share field's label "Dashboard link" is visually hidden.
4. Unchanged: the `check` icon and "Copied" for 2 seconds, the `loadFailed` texts.

## Impact

Specs: `widget-inspector` ("Copy button", modified), `dialog-notice` (a new requirement for Share), `copy-for-ai` ("Dashboard Copy for AI", modified: the item's failure text). Code later: `CopyButton`, `share-dialog.tsx`, `frontend/src/copy.ts`, their stories and tests. The long sentence is removed (`COPY_FAILED` changes value).
