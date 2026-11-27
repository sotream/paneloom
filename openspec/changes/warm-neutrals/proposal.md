## Why

The light-theme neutrals sit at hue 40–51° with near-zero saturation in the mid and dark tones. Next to the warm illustrations they read as olive-grey, and `text-default` (`#17181A`) is cool. The designer re-exported the light collections with warm neutrals of the same luminance (each token within ±0.003 relative luminance of its old value), plus one new token, `accent-illustration`.

This change is **spec only**. Nothing is implemented until the owner approves it.

## What changes

- Replace `packages/catalog/tokens/export/color.light.json` and `data.light.json` with the designer's new export. `color.dark.json`, `data.dark.json` and all other files stay byte-identical.
- 16 light values change (13 in `color`: `surface-canvas`, `surface-default`, `surface-sunken`, `surface-popover`, `surface-skeleton`, `surface-skeleton-strong`, `text-default`, `text-inverse`, `text-muted`, `text-subtle`, `border-default`, `border-strong`, `border-control`; 3 in `data`: `chart-grid`, `series-context`, `series-other`). Other differences in the export are hex letter case only.
- 1 new token: `color.accent-illustration` (`#fa8347`), generated as `--color-accent-illustration`. For illustrations only, never UI; 2.0–2.3:1 on the light surfaces, so it fails 3:1 by design. **No code, story or style uses it in this change.**
- Regenerate the token output (`dist/tokens.css`) with the existing converter and commit what the repo commits.
- Search the whole repo for the old light hex values and `rgba(103,100,92,…)` (list in `design.md`). Replace a hit with its CSS variable only where it is unambiguously a token written as a literal. List every other hit in the PR description and leave it.
- Update visual snapshots if any exist and say so in the PR.

## Resolved: `series-other`

The first delivery of `data.light.json` lacked `data.series-other`. The corrected file adds it from Figma: light `#8C7F73` (old `#84817A`, relative luminance 0.2199 against 0.2201), dark stays `#767470`. Contrast on the light surfaces: 3.38:1 on `surface-canvas`, 3.61:1 on `surface-default`, 3.18:1 on `surface-sunken`, so the 3:1 floor of the `series-other` change holds. The file has 15 data tokens, as before.

## Hard rules

- Dark token files unchanged.
- `accent-illustration` unused in the UI.
- Hard-coded values that cannot be mapped to one variable unambiguously are only listed in the PR description, not fixed.
- The two delivered files are not committed from the repo root. The root copies are removed (kept outside the repo); only the replaced files under `packages/catalog/tokens/export/` are committed.
- Commits and the PR carry no AI attribution (`CLAUDE.md`). PR to `main`, label `design-system`, title "Tokens: warm neutrals in the light theme (+ accent-illustration)".
