## 1. Foundations

- [ ] 1.1 A test that design-system CSS has no literal duration or `cubic-bezier(`
- [ ] 1.2 An enter/exit helper (`data-state`, unmount on `animationend`) in the design system
- [ ] 1.3 Reduced-motion layer: zero `transform`, `width`, `clip-path`, `top`, stagger and shimmer; keep `opacity` on `--motion-duration-fast`

## 2. Elements

- [ ] 2.1 Widget appear (fade + 4 px rise) and stagger (canvas computes the index); no artificial delay
- [ ] 2.2 Skeleton to content cross-fade
- [ ] 2.3 Chart first draw (line with its dashed segment, bars from the axis; table and KPI fade only)
- [ ] 2.4 New data after a filter or refine fades in over base, no redraw
- [ ] 2.5 Sort and chart/table: bar move over slow/standard, chart/table cross-fade; reduced-motion sort as a cross-fade
- [ ] 2.6 Menus and popovers (fade + 4 px rise from the trigger), tooltips
- [ ] 2.7 Inspector slide (slow, standard) with synchronised canvas width, or overlay; reduced motion: width at once, content fades
- [ ] 2.8 Dialog scale 0.98 to 1 and scrim fade
- [ ] 2.9 Highlight of a changed widget (`accent-wash`, in base, hold 1200 ms, out slow; separate from selected)
- [ ] 2.10 Hover, press, focus, checkbox, tab underline

## 3. Closing

- [ ] 3.1 Stories show each state; the layout check runs with reduced motion
- [ ] 3.2 `docs/design-system.md`, `docs/ui.md`, `CHANGELOG.md`; `pnpm check` and `pnpm build` pass
