Spec first, then the code in its own commit, with no AI attribution. The tester group is black-box and written from the spec only. Archive after this PR is merged. Use node v24 (`export PATH="$HOME/.nvm/versions/node/v24.22.1/bin:$PATH"`).

## 1. Design system (`packages/design-system`)

- [ ] 1.1 `src/icons.tsx`: import `PlugZap` and `RotateCcw` from `lucide-react`; add `PlugZapIcon` (`<PlugZap size={size} className={className} aria-hidden="true" />`, no gesture) and `RotateCcwIcon` (same shape with `withGesture(className, "rotate-ccw")`), each with `({ size = 16, className = "pl-icon" }: IconProps)` like `SendIcon` (line 95); export both from `src/index.ts` (the icons export line 38)
- [ ] 1.2 `src/styles/icon-motion.css`: add `@keyframes pl-gesture-spin-back { from { transform: none; } to { transform: rotate(-360deg); } }` after `pl-gesture-spin`; add `.pl-gesture--rotate-ccw` to the `overflow: visible` list, to the `:is(path, rect)` `transform-box: view-box` list and to the `transform-origin: 12px 12px` rule (the one with `.pl-gesture--rotate path`); add the hover rule (same selector as the `.pl-gesture--rotate path` one, `animation: pl-gesture-spin-back var(--motion-duration-gesture) var(--motion-ease-standard)`) in `@media (hover: hover)` and the `animation: none` twin in `@media (prefers-reduced-motion: reduce)`; add a sentence to the file's header comment ("Reset turns once the other way")
- [ ] 1.3 `src/Button.tsx`: `ButtonProps` becomes a union: `ghost` requires `icon: ReactNode`, the other variants keep it optional (for example `type Base = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { size?; trailingIcon?; children: ReactNode }`, `ButtonProps = Base & ({ variant: "ghost"; icon: ReactNode } | { variant?: "primary" | "secondary" | "danger"; icon?: ReactNode })`); update the `variant` doc comment ("ghost: quiet, neutral, always with a leading icon"); the runtime markup does not change. The frontend wrapper in `packages/frontend/src/ui/index.tsx:100-104` must keep type-checking (a `variant="link"` button then requires `icon`; make its props a union the same way, `link` requires `icon`)
- [ ] 1.4 `src/DataNote.tsx:16`: give the action Button `icon={<ChevronDownIcon />}` (import from `./icons.js`); no new prop
- [ ] 1.5 `src/FilterBar.tsx:21`: `icon={<RotateCcwIcon />}` on Reset
- [ ] 1.6 `src/FilterMultiSelect.tsx:114`: `icon={<CloseIcon />}` on Clear
- [ ] 1.7 Fix every `variant="ghost"` Button of the design-system tests and stories that has no icon (the type check names them): `test/controls.test.tsx`, `test/data-note.test.tsx`, `test/dialog.test.tsx`, `test/widget-shell.test.tsx`, `test/inspector.test.tsx`, `test/motion-components.test.tsx` (give each an `icon={<PlusIcon />}` or the icon of its case; keep what the test checks)
- [ ] 1.8 Stories (`packages/storybook/stories`): `Button.stories.tsx` (the variants grid: ghost with an icon; add a ghost with `RotateCcwIcon`), `Dialog.stories.tsx:93` (Test connection with `PlugZapIcon`), `Filter.stories.tsx:82` (Clear with `CloseIcon`), `Motion.stories.tsx` (`rotate-ccw` next to `rotate` in Icon gestures); both themes
- [ ] 1.9 Tests: in `test/icon-gestures.test.tsx` add `"rotate-ccw"` to `names` (hover and reduced-motion twins), and a test that `RotateCcwIcon` has `pl-gesture--rotate-ccw` also with a custom `className`, that `PlugZapIcon` has no `pl-gesture--` class, and that `pl-gesture-spin-back` rotates to `-360deg`; in `test/controls.test.tsx` the scenarios of `controls` (ghost children are icon then label; a ghost Button without `icon` is a type error via `// @ts-expect-error`; the others stay optional); `data-note.test.tsx` (the action has `svg` before the label); the filter tests (Clear has an icon, Reset has an icon); `dialog.test.tsx` (a `connect` footer with a ghost "Test connection" holding `PlugZapIcon`); `drift.test.ts` and `contrast.test.ts` pass

## 2. Frontend (`packages/frontend`)

- [ ] 2.1 `src/screens/Sources.tsx:495`: Test connection `icon={<PlugZapIcon />}` (the label still switches to "Testing..." while busy; the icon stays)
- [ ] 2.2 `src/canvas/history.tsx:179`: the Show all / Show fewer button `icon={<ChevronDownIcon />}` (import from `@paneloom/design-system`, line 3)
- [ ] 2.3 `src/canvas/query-tab.tsx:118`: Change `icon={<PencilIcon />}` (the `aria-label` "Change: <row text>" stays); `:276`: the export's Cancel `icon={<CloseIcon />}`
- [ ] 2.4 Tests: `test/history.test.tsx` (Show all has an svg before its label, label and `aria-expanded` unchanged), `test/query-tab.test.tsx` (Change and Cancel have an svg, names unchanged), a Sources test (Test connection has an svg and is disabled/labelled as before while busy), `test/buttons.test.tsx` (a `variant="link"` Button with `icon` renders the ghost class); every existing `variant="link"` or ghost test keeps passing
- [ ] 2.5 `pnpm --filter @paneloom/frontend exec tsc --noEmit` (or the repo's typecheck) finds no ghost or `link` Button without `icon`

## 3. Docs

- [ ] 3.1 `docs/design-system.md`: the icon table (line 35 area) gets `PlugZapIcon` and `RotateCcwIcon`; the Icon gestures row (line 163) gets "Reset turns once counter-clockwise" and `RotateCcwIcon`; the Button row says "a ghost Button always has an icon"
- [ ] 3.2 `CHANGELOG.md` under `[Unreleased]`: "Ghost buttons and icons (`ghost-button-icons`)": Added `PlugZapIcon`, `RotateCcwIcon`, the `rotate-ccw` gesture; Changed a ghost Button always has a leading icon (type rule); Changed Test connection, Show all, Reset, Clear, Change and the export's Cancel have icons
- [ ] 3.3 `alerts-review-448` is not edited (merged); this change closes its item 18 (note in the PR text)

## 4. Closing

- [ ] 4.1 `pnpm check`
