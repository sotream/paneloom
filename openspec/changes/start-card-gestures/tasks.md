## 1. Selector

- [ ] 1.1 `packages/design-system/src/styles/icon-motion.css`: in every set 3 hover rule and its `animation: none` twin in the `@media (prefers-reduced-motion: reduce)` block, change the prefix `:is(.pl-icon-button, .pl-button, .pl-menu-item)` to `:is(.pl-icon-button, .pl-button, .pl-menu-item, .pl-idea, .pl-choice-card)` (keep `:is(:hover, :focus-visible):not(:disabled, [aria-disabled="true"]):not([data-quiet])`; keep the `@media (hover: hover)` wrapper). Do not touch rules that name `.pl-merged-marker`. Update the header comment (line 2) to name the cards. The `:has(> .pl-gesture--chevron)` rule keeps its meaning.

## 2. New gestures

- [ ] 2.1 `packages/design-system/src/icons.tsx` (lines 176-181): `HashIcon` and `ChartBarIcon` use `withGesture(className, "hash")` and `withGesture(className, "chart-bar")` as `ChartColumnIcon` does with `"chart-column"`; fix the doc comment ("they mark a kind, so they are still" is no longer true).
- [ ] 2.2 `icon-motion.css`, hover rules (copy the `chart-column` rules at lines 145-147, replace the class and the children). `chart-bar`: `.pl-gesture--chart-bar path:nth-child(4)` `pl-gesture-draw`, `--len: 3.1`, no delay; `path:nth-child(3)` `--len: 12.1`, delay `var(--motion-stagger)` with `backwards`; `path:nth-child(2)` `--len: 8.1`, delay `calc(var(--motion-stagger) * 2)` with `backwards`. The axis (child 1) has no rule. `hash` (all `line`, `--len` is the length plus 0.1): `line:nth-child(3)` `--len: 18.2`, no delay; `line:nth-child(4)` `--len: 18.2`, delay `var(--motion-stagger)`; `line:nth-child(1)` `--len: 16.1`, delay `calc(var(--motion-stagger) * 2)`; `line:nth-child(2)` `--len: 16.1`, delay `calc(var(--motion-stagger) * 3)`; all with `backwards`, all `pl-gesture-draw var(--motion-duration-gesture) var(--motion-ease-standard)`. No transform anywhere.
- [ ] 2.3 Same file: add `.pl-gesture--hash` and `.pl-gesture--chart-bar` to the `overflow: visible` list (line 74). Not needed in the `transform-box` list (nothing is transformed).
- [ ] 2.4 Same file: in the reduced-motion block add `animation: none` twins for the six new rules (copy lines 229-231 for the pattern).

## 3. Catalogue

- [ ] 3.1 `packages/design-system/src/icon-catalogue.ts` (lines 77, 79): `HashIcon` and `ChartBarIcon` become `kind: "action"` with gesture text "The upright strokes draw, then the crossbars." and "The bars draw out from the axis one after another."; fix the header comment if it names them.
- [ ] 3.2 `packages/design-system/src/IdeaCard.tsx` and `SourceChoiceCard.tsx`: no markup change expected (the selector reaches the icon inside `.pl-idea` and `.pl-choice-card`). Check the `aria-hidden` tile still hides the glyph.

## 4. Storybook

- [ ] 4.1 `packages/storybook/stories/Motion.stories.tsx` (Icon gestures story, near line 276): add labelled `IdeaCard` examples for `KpiCard` (hash) and `BarChart` (chart-bar), and a `SourceChoiceCard` with `DatabaseIcon`; hover text says "glyph draws on hover". `IdeaCard.stories.tsx` needs no change.

## 5. Tests

- [ ] 5.1 `packages/design-system/test/icon-gestures-3.test.tsx`: add `hash` and `chart-bar` to the set 3 list (line 26) and the class table (line 78); pin the `chart-bar` rules like the chart-column pin (lines 62-64: child, `--len`, delay) and the `hash` rules (children 3, 4, 1, 2 with delays 0, 1, 2, 3 staggers, `line` selector); a hover rule and an `animation: none` twin exist for each; geometry of both icons equals the Lucide icon.
- [ ] 5.2 Same test: every set 3 hover rule's prefix includes `.pl-idea` and `.pl-choice-card`; no rule for the cards lies outside `@media (hover: hover)`; the `.pl-merged-marker` rule is unchanged.
- [ ] 5.3 `packages/design-system/test/icon-catalogue.test.tsx` and `packages/design-system/test/start-cards.test.tsx`: `HashIcon` and `ChartBarIcon` are `action` with a gesture class; the glyph of `IdeaCard` has `pl-gesture--hash` for `KpiCard`, `--chart-line`, `--chart-bar`, `--table-2`; the existing pin that says they are still (search for `status` near `HashIcon`) changes.
- [ ] 5.4 `packages/storybook/test/storybook.test.ts` and `tester-icon-gestures-3.test.ts`: the new stories render; hover on the `BarChart` idea card changes the computed `animation-name` of `path:nth-child(4)` of its glyph; no animation without hover; a change row type icon in `ChatChangeRow` shows none on hover.

## 6. Verify

- [ ] 6.1 `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`, then `pnpm -r typecheck`, `pnpm -r lint`, `pnpm --filter @paneloom/design-system exec vitest run`, `pnpm build-storybook`, then `pnpm --filter @paneloom/storybook exec vitest run` (the storybook test needs the build first). Also the tester browser suites with `A11Y_BROWSER`. Look at both cards in the browser: hover and Tab, and reload (nothing plays on appear).
