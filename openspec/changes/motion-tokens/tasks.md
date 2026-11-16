## 1. Export

- [ ] 1.1 Copy `color.light.json`, `color.dark.json`, `motion.json` into `packages/catalog/tokens/export/` byte for byte; README date 2026-11-16 and `motion` in the list

## 2. Converter

- [ ] 2.1 `cubicBezier`: four finite numbers, x in [0, 1], written `cubic-bezier(a, b, c, d)`
- [ ] 2.2 The root `motion` is left out of the name
- [ ] 2.3 Tests: valid curve, duration, motion naming, old name rejected, each rejection (not an array, wrong length, not a number, not finite, x out of range)

## 3. Reduced motion

- [ ] 3.1 `widget-shell.css`: replace the 30% / 93% rule; opacity pulse over 2 s, full width; skeleton shimmer off
- [ ] 3.2 A global rule removing transform, width, clip-path and top transitions and animations under `prefers-reduced-motion`; opacity over `--motion-duration-fast`

## 4. Docs and closing

- [ ] 4.1 `docs/catalog.md`, `docs/design-system.md`, `CHANGELOG.md`
- [ ] 4.2 `pnpm check` and `pnpm build` pass; the a11y job passes
