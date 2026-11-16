## Why

The designer's full export (2026-11-07: `color.*`, `data.*`, `dimension`, `typography`, `effect`) stops the converter at the first dimension token: `dimension.space-1: code syntax says var(--space-1) but the CSS name is --dimension-space-1`. All 19 tokens of `dimension.json` fail the same way. In Figma the collection is called `dimension` and the variables are `space-1`, `radius-widget`, `size-control-m`, so Figma shows `var(--space-1)`. The converter uses the file root as the first part of the name, which is right for `color`, `data`, `typography` and `effect` (their code syntax includes the root) but not for `dimension`. Every other file in the export already converts.

## What Changes

- The root `dimension` is a collection name only: its tokens get CSS names without it (`--space-1`, `--radius-widget`, `--opacity-disabled`, `--layout-columns`). The other roots keep their place in the name.
- The code syntax check stays strict and is the guard for this rule: it compares against the name the converter produces.
- Documented in `docs/catalog.md`: which roots are part of the name and which are not.
- Unchanged: `$type: number` values (`layout-columns: 12`, written without a unit), aliases across collections (`data.semantic-neutral` to `{color.text-subtle}`; directory mode already loads all files), the order of shadow layers as given, a literal shadow colour, `letterSpacing` as the designer sends it.

## Capabilities

### New Capabilities

- `dimension-export`: the naming of tokens from the `dimension` collection.

### Modified Capabilities

None.

## Impact

- `packages/catalog/src/tokens.ts`, tests in `packages/catalog/test/`, `docs/catalog.md`, `CHANGELOG.md`.
- Output for the committed tokens is unchanged unless it has a `dimension` root (to be checked in task 1.1).

## Out of scope

- Committing any file from the designer's export; tests use neutral samples of the same shape.
- Removing `opacity-disabled` (decision of 2026-11-02, not recorded in this repository): the export still contains it with value 0.55, so the converter converts it. Dropping it is done by the designer in Figma, or by not committing it; no exclusion mechanism is added.
- Converting `letterSpacing` from px to em (see open questions).
