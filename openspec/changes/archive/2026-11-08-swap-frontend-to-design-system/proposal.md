## Why

`packages/frontend` still uses an interim theme (`src/theme.css`) and its own primitives (`src/ui`, `src/canvas`), written before the design system existed. The header of `theme.css` says it is replaced by the designer's tokens and that `src/ui` is swapped for the design-system components once group 5 ships them. Button, IconButton, ShowQuery, WidgetShell, KpiCard, Tooltip and the fonts now exist.

The design-system CSS only works with the designer's token variables, and those are not in the repository: her export is a local, ignored folder (`design-exports/`). A production image is built from the repository, so without the tokens in it the app would ship unstyled. Part 1 therefore puts one current export into the repository (the repository is private; her approval and the licence stay tied to D4, before the repository opens). Part 2 swaps the components.

## What Changes

Part 1, tokens in the repository:

- One current export is committed under `packages/catalog/tokens/export/`, unchanged, with a `README.md` that names the export, its date and that it is the designer's work.
- The frontend build generates the CSS variables from it (both themes), replacing the interim colour, type and spacing variables.
- The drift test of the design system runs against that committed export instead of the optional local folder.

Part 2, components:

- `Button` and `LinkButton` of `src/ui` use the design-system `Button` (`primary` stays for a screen's one main action, as before it is a decision per screen).
- The widget frame in `src/canvas` is the design-system `WidgetShell`, with its seven states; the frontend's own `KpiCard` body is the design-system `KpiCard` fed from the run result.
- The stylesheet of the design system and its fonts are loaded once at the app root; `theme.css` and its contrast test are removed.
- `DataTable`, charts, filters, forms, dialog, table and notices stay as they are, restyled only through the token variables, until the designer delivers their components.

## Capabilities

### New Capabilities

- `frontend-theme`
- `frontend-components`

## Impact

- `packages/catalog/tokens/export/`, `packages/frontend/vite.config.ts`, `src/theme.css` (removed), `src/ui`, `src/canvas`, `src/main.tsx`, `test/theme.test.ts` (replaced), `docs/ui.md`, `docs/design-system.md`, `.gitignore`, `CHANGELOG.md`.
- The dashboard description and the catalog do not change.

## Out of scope

- DataTable, BarChart, LineChart and Filter components of the design system (not delivered).
- Storybook.
- Navigation and pages that nest a dashboard.
- Licence and copyright of the tokens (D4).
