## Why

In "Upload CSV" a static `info` Notice about the sandbox database and formulas reads like a warning about the chosen file, while the one consequence worth knowing (Paneloom keeps a copy) is not said. Designer issue: https://github.com/sotream/paneloom/issues/1256

## What Changes

- Remove the `info` Notice from "Upload CSV". Error Notices stay.
- In "Upload CSV" only, the hint under the file field gains: "Paneloom keeps a copy: later changes to your file won't show here until you replace it."
- "Replace the file of …" is unchanged.

No API change, no database migration, no model prompt change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `source-screens`: the "Upload a CSV" form (hint, no Notice); the hint of "Replace file" stays.
- `form-components`: the hint of the Upload CSV drop zone; the sandbox sentence no longer stays.

## Impact

`packages/frontend/src/messages.ts`, `packages/frontend/src/screens/Sources.tsx`, `packages/frontend/test/sources.test.tsx`, `packages/backend/test/tester-review-fixes-ui.integration.test.ts`, `docs/ui.md`.
