## Why

The delta `source-delete-cascade` of `replace-csv-source` (not yet archived) modifies the requirement "Source row menu" and lists "View data" first among the items of the row's ⋯ menu, with "Replace file" after it. Since `review-fixes-1` (archived 2026-11-18) "View data" is a link in the row only and is not again in the menu, so the order in the delta is no longer true: the menu of a CSV source is "Replace file", a divider and "Delete source", and that of a PostgreSQL source is "Delete source" alone (`packages/frontend/src/screens/Sources.tsx`). A change that is not archived is not edited by another change's author, so the correction is a change of its own.

## What Changes

- `source-delete-cascade`: the requirement "Source row menu" is given whole with the menu as it is: no "View data" item; "Replace file" (CSV only), a divider only with it, and Delete last.
- Code: none. The `Sources` tests already follow `review-fixes-1`.

## Capabilities

### Modified Capabilities

- `source-delete-cascade` (modified by `replace-csv-source`, not yet archived): the requirement "Source row menu".
