# Token export

The design tokens of Paneloom, as exported from the Figma file by the designer (dokiart, dokiart.com) on 2026-11-18, unchanged: DTCG JSON, one file per collection and theme (`color`, `data`, `dimension`, `typography`, `effect`, `motion`).

`pnpm --filter @paneloom/catalog build:tokens` turns them into CSS custom properties (`dist/tokens.css`); the frontend build does the same. To update, replace these files with a new export in one pull request. Do not edit a value by hand: the designer owns them. Licence: see `LICENSE` and `NOTICE` at the root.
