## Context

Source: the designer's Figma file, read on 2026-11-07. Her notes on KpiCard: it is the body of a WidgetShell only (title, period, Show query, Edit and all states come from the shell); it fills the shell body; "in code the AI passes value, previous, polarity (and limit for threshold); the component computes direction, colour and the state of the meter"; Figma variants show the rendered result.

## Decisions

1. **Plain data in, everything computed inside.** `KpiCard` props: `value` (text, already formatted by the caller from the catalog's `format`, `unit`, `decimals`), `variant` (`default` or `compact`), `current`, `previous`, `polarity` (`higher_is_better`, `lower_is_better`, `neutral`), `comparison` (text such as "vs Sep"), `threshold` (`{ limit, max, limitText }`, replaces the change row), `series` (numbers, `null` for missing), `note`. The component never formats the value and never reads a query.
2. **`variant` instead of Figma's `size`.** Figma calls the forms `3x3` and `3x2`. They are forms, and the catalog already has `variant` `default` and `compact`; `default` is the `3x3` form (kpi-xl value, sparkline), `compact` is the `3x2` form (kpi-m value, no sparkline). The sparkline is tied to the variant, as in Figma.
3. **Delta rule.** Change in percent is `(current - previous) / |previous|`, one decimal, signed (`+4.2%`, `-1.3%`). No previous, or a previous of 0, gives `none`. A change that rounds to `0.0%` gives `neutral` and a right arrow. Otherwise the direction is `up` or `down` and the result follows polarity: `higher_is_better` makes up favourable and down unfavourable, `lower_is_better` the reverse (churn going down is favourable), `neutral` makes both directions `neutral` and keeps the up or down arrow. Colour comes from the result, never from the direction alone.
4. **Meter rule.** Track 0 to `max` (default 100, so a percentage metric works as is). Fill is `current / max`, the marker is at `limit / max`, both clamped to 0 to 1. `current > limit` is `above`: fill, a `TriangleAlert` icon and the text "Above threshold" in `semantic-threshold`. Otherwise `below`: fill `semantic-neutral`, "Below threshold" in `text-subtle`, no icon. The limit text defaults to `limit <limit>%`.
5. **Sparkline.** An SVG stretched to the card body; the stroke stays 1.5 px (`vector-effect: non-scaling-stroke`). Line `icon-muted`, round caps; a `null` breaks the line, with no bridge and no marker. The end dot (6 px `icon-default`, 2 px `surface-default` ring) sits on the last non-null point and is an element of its own so it does not stretch. Fewer than two points draws nothing. It is decorative (`aria-hidden`): the number and the Delta carry the meaning.
6. **Value.** One line, truncates, `text-default` only (the value is never coloured), proportional figures from the `kpi-*` style. The Delta number uses the `data` style (tabular figures).
7. **Layout.** The card fills the shell body: width and height 100%, a column with `space-2` between the parts; the sparkline takes the rest of the height.
8. **Accessibility.** Arrows and the meter icon are `aria-hidden`; the direction is in the signed number and the result is in the words, so nothing depends on colour or on the icon.

## Open questions (for the designer unless noted)

1. **Meter scale.** The track's 100 % is not defined in Figma (the drawn fill is 97.4 % and the limit 85 %). Is the metric a percentage, or does the card need a `max`? Decision 4 assumes `max`, default 100.
2. **Neutral polarity.** What should a metric with no good direction show? Decision 3 shows the signed number with an up or down arrow in the neutral colour. Figma only builds `neutral` with the right arrow.
3. **Forms and sizes.** Figma draws KpiCard at 3 columns by 3 and 2 rows; the catalog draft says 2 x 2 up to 4 x 3. Which grid sizes get which form, and does the compact form apply at 4 x 3 or at 2 x 2? Until answered the component fills whatever it is given and the caller picks the variant. (Also an owner decision: the layout rules are enforced by the validator.)
4. **Catalog props (owner).** `polarity` and a threshold are not props of the catalog's `KpiCard`, so the model cannot set them; without them every card is `neutral` with no meter. Adding them changes the dashboard description and its version. A separate change.
5. **Zero previous.** A previous of 0 gives "No comparison". Is that what she wants, or an absolute change?

## Risks

- The percent rule and the meter rule are my reading of her notes; a wrong reading shows up as a wrong number, so the tests pin both with plain examples.
