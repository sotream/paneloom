## Decisions

1. **Token source.** The export README says the files are the designer's, replaced whole and never edited by hand. The implementation therefore takes a new export from the designer that holds `color-surface-hover` (light `{color.surface-sunken}`, dark `#2D2E32`). If the export is late, the same rule as `pending-tokens.css` applies (an interim definition with the drawn values, a test that fails when the export gains the token); that is a choice for the owner, not done here.
2. **One rule, one test.** A CSS-parsing test lists every selector with a state (`:hover`, `:focus*`, `[data-active]`, `[data-open]`, `[data-selected]`, `--highlighted`) and fails when one sets `surface-sunken`. This is the "done when" of the issue, and it catches a new selector later. Existing tests that read single rules (`controls.test.tsx`, `menu.test.tsx`, `form.test.tsx`, `data-table.test.tsx`, `bar-chart.test.tsx`) assert `surface-sunken` for hover today and follow.
3. **Selectors beyond the issue.** `.pl-filter-menu-item--highlighted` and `.pl-jobs__row[data-selected]` are state fills on `surface-sunken` that the issue did not list; they are included because the rule "the only hover and focus fill" would otherwise be false. `.pl-cal-day:focus-visible` uses `surface-popover` and is left alone; `.pl-segmented__option:hover` uses `surface-default` and is left alone.
4. **Chat change row.** `.pl-summary__row` uses `accent-wash` today, so moving it is a visible change in both themes, as the issue says ("use the new token there too").

## Open decision: the dark value against existing contrast rules

Computed from `color.dark.json` and `data.dark.json` (WCAG relative luminance):

| Pair on `#2D2E32` (dark) | Ratio | Rule | Result |
| --- | --- | --- | --- |
| `text-default` `#ECEAE4` | 11.27 | 4.5 | ok |
| `text-muted` `#B9B6AE` | 6.69 | 4.5 | ok |
| `text-subtle` `#94918A` | 4.31 | 4.5 | below |
| `data-series-other` `#767470` (the Other row on hover) | 2.91 | 3 | below |

Reference points: the same `data-series-other` on `surface-sunken` `#18191B` is 3.77 and on `surface-default` 3.53; `#2D2E32` is 1.22:1 to `surface-default` and 1.10:1 to `surface-popover`. In the light theme (`#f0e7dc`, unchanged) `text-subtle` is 4.78 and the Other bar 3.18, so nothing changes there.

`text-subtle` sits on hovered rows in `.pl-option__trailing`, `.pl-option__desc`, `.pl-filter-option__count`, `.pl-activity__secondary`, `.pl-jobs__secondary`, `.pl-td--missing` and `.pl-td--subtle`. Two ways out, for the designer and the owner: (a) a darker hover, about `#292A2E` or darker (gives 3.07:1 and 4.56:1 and still lifts 1.16:1 over `surface-default`; the limit of luminance is 0.0241), or (b) keep `#2D2E32` and lighten dark `data-series-other` and `text-subtle`, which are other tokens of the designer. This spec keeps the contrast rules as they are and fails on neither silently.

## Out of scope

No hover on `.pl-field-native--readonly` (it stays recessed and has no hover change), no new states, no motion changes, no change of `surface-sunken` itself, `data-series-other` or any text token.
