## Why

The designer finished the first Figma tokens (light and dark themes) and the atoms, and wants to test the chain Figma, tokens, code on one component, then check that a model assembles a dashboard from the contract with a small set (a widget shell in three states, `KpiCard`, a table). Two things in this repository block that, and both can be done without her files:

- The token converter reads one token file and writes one `:root` block. It cannot express a dark theme, so her export would not pass through.
- The catalog has no vocabulary for widget states. `docs/spec.md` section 7 says states are catalog-level, but nothing in `@paneloom/catalog` names them, so the renderer and any test of the shell would each invent their own.

## What Changes

- The token converter accepts an optional second token file for the dark theme. The base file stays the light theme and the default. The CSS output gains a dark block under `:root[data-theme="dark"]` and the same block under `prefers-color-scheme: dark` for visitors who have not chosen a theme. Only tokens whose value differs from the base are written to the dark blocks.
- The catalog package exports a small, frozen vocabulary of widget states: `ready`, `loading`, `error`, with a one-line meaning each and the props a shell needs per state (a title in every state; an error code in `error`). The set is the one the designer builds first; the other states of `docs/spec.md` section 7 are added later as new entries.
- `docs/catalog.md` documents both, and `docs/spec.md` section 7 points to the vocabulary.

## Capabilities

### New Capabilities

- `theme-tokens`: the dark theme input, its output and its validation.
- `widget-states`: the exported state vocabulary and its documentation.

### Modified Capabilities

None. The dashboard description, the component list and `DASHBOARD_VERSION` do not change.

## Impact

- `packages/catalog/src/tokens.ts`, `tokens-cli.ts`, a new `widget-states.ts`, `index.ts`, tests in `packages/catalog/test/`, `docs/catalog.md`, `docs/spec.md`, `CHANGELOG.md`.
- The committed `tokens/tokens.json` is unchanged and no dark file is committed, so the generated CSS is byte-for-byte the same until the designer's export arrives.

## Out of scope

- A `WidgetShell` entry in the component catalog. The model chooses what a widget shows (`KpiCard`, `DataTable`, and so on); the shell is the frame the renderer puts around every widget and the model never emits it. Making it a catalog component would let the model pick a frame instead of content and would change the public schema. The shell lives in the design system (group 5) and uses the vocabulary from this change.
- The Tailwind theme, the Button on shadcn and any design-system component: group 5, after the designer's export.
- A `Table` rename: the catalog name stays `DataTable` unless the designer and owner decide otherwise; a rename is a breaking change and would bump the major version.
- Any file from Figma, and anything about the designer's contact details.
