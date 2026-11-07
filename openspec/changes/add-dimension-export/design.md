## Context

The designer's decision D5 says the Figma name and the CSS name are the same. The export shows how: for `color`, `data`, `typography` and `effect` the code syntax contains the root (`--color-surface-canvas`), for `dimension` it does not (`--space-1`). The root of a `dimension` file is the Figma collection, and in Figma the variable names are `space-1`, `radius-widget` and so on.

## Decisions

1. **Drop the root `dimension` only.** One constant in the converter, not a setting and not a per-file option. The alternative, asking the designer to rename the collection or the variables to `dimension/space-1`, keeps the converter uniform but changes her file; this change does not require it.
2. **The check is not relaxed.** It still compares code syntax with the produced name, so a wrong guess about any root fails the build with the token and both names.
3. **Duplicates.** A `dimension` token named like a token of another root (for example `dimension.color-x` and `color.x`) cannot collide, since the other roots keep their prefix; the existing duplicate check stays.

## Open questions for the owner

1. **Naming.** Drop `dimension` in the CSS name (recommended, matches what Figma shows), or ask the designer to change Figma?
2. **`letterSpacing` of `kpi-*`.** Figma holds a percentage, the export carries `-0.88px` and `-0.28px`. In px the value is fixed to one font size; `-0.02em` would follow the size. Needs the designer's export setting or a converter step. Not decided here.
3. **`opacity-disabled`.** Where is the 2026-11-02 decision recorded, and who removes the token?

## Risks

- A future `dimension` token whose code syntax includes the root would fail the check loudly; the fix is a small change.
