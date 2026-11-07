## Why

The tokens name the families `Geist` and `Geist Mono`, and the designer confirmed (2026-11-07) that the official files from `vercel/geist-font` (SIL OFL 1.1) are the right ones. The project rule is that fonts are self-hosted, with no CDN. Today the design system sets `font-family` from the tokens but ships no files, so the text falls back to a system font.

## What Changes

- The design-system package ships the Geist and Geist Mono variable `woff2` files and the OFL licence text.
- A stylesheet `fonts.css` declares the `@font-face` rules with relative URLs and is imported by `styles.css`.
- A test checks that the declared families match the family names in the tokens, that every file exists, and that the licence file is next to the fonts.

## Capabilities

### New Capabilities

- `fonts`

## Impact

- `packages/design-system/src/fonts/`, `packages/design-system/src/styles/fonts.css`, the copy script, tests, `docs/design-system.md`, `CHANGELOG.md`.
- The files are taken once from the `geist` npm package at an exact, old enough version and committed; the package is not a dependency.

## Out of scope

- Switching `packages/frontend` to the design system (its own `--font-body` stays a system stack until then).
- Subsetting or other formats.
