## Why

The designer answered the open questions (2026-11-04): the export is DTCG JSON, one file per collection and mode (`color.light`, `color.dark`, `data.light`, `data.dark`, `dimension`), aliases are kept unresolved (`{color.surface-canvas}`), the `code syntax` goes into `$extensions`, and Figma names use dashes, so the CSS name is the Figma name. `DataTable` is the agreed component name. This closes decision D5.

The token command from the previous change reads one base file and one dark file. Her export is five files, and aliases cross collections (a `data` token may point at a `color` token). Without a way to merge several files per theme, her export cannot pass through the converter.

## What Changes

- The token command accepts a directory. Files are grouped by name: `<collection>.json` and `<collection>.light.json` belong to the base (light) theme, `<collection>.dark.json` to the dark theme. All base files are merged into one tree, all dark files into another, then the existing conversion runs. The committed `tokens/tokens.json` and an optional `tokens/tokens.dark.json` already follow this naming, so the default input stays correct and the output does not change.
- Two files that define the same token path are an error naming the path and both files. An unknown file name pattern is an error, so a typo does not silently drop a theme.
- `docs/spec.md` records D5 as decided (dashes, `{color.surface-canvas}` aliases, CSS name equals Figma name) and `DataTable` as the agreed name. `docs/catalog.md` documents the file naming.

## Capabilities

### New Capabilities

- `token-sources`: merging several export files per theme, the naming convention and its errors.

### Modified Capabilities

None. The conversion rules, the output format and the catalog do not change.

## Impact

- `packages/catalog/src/tokens.ts` (merge helper), `tokens-cli.ts` (directory input), tests in `packages/catalog/test/tokens.test.ts`, `docs/catalog.md`, `docs/spec.md`, `CHANGELOG.md`.
- The generated CSS for the committed tokens is unchanged byte for byte.

## Out of scope

- Typography and effect (shadow) tokens. The designer will add them, and DTCG gives them composite values (an object, not a string). The converter rejects a composite `$value` today. How a composite maps to CSS depends on the exact shape her export produces, so it waits for a sample file and gets its own change. `$extensions` (code syntax, tabular numbers) is already ignored by the converter.
- Reading the code syntax from `$extensions` to check CSS names. Possible later as a consistency check once real files exist.
- The Tailwind theme and the Button component: design-system group 5, after the first real export is in the repository and approved by the designer.
- Committing any file from Figma: the designer's consent comes first (decision D4 and the README credit).
