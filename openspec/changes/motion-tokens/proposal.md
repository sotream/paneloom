## Why

Round 7 of the designer's export (2026-11-16) adds one colour token, `status-error-hover` (light `#951E42`, dark `#F48CA4`), and a new collection `motion`: five durations (`motion-duration-fast`, `-base`, `-slow`, `-chart`, `motion-stagger`) and three easing curves (`motion-ease-standard`, `-enter`, `-exit`). The converter stops on the easing curves: a `cubicBezier` value is an array of four numbers and the converter accepts only typography and shadow composites. The designer also asked for reduced-motion behaviour: with `prefers-reduced-motion`, motion is removed, opacity still fades, the skeleton does not shimmer and the progress bar pulses instead of moving.

## What Changes

- Commit the 2026-11-16 export byte for byte: `color.light.json`, `color.dark.json`, new `motion.json`; the export README gets the new date and lists `motion`.
- Converter:
  - `$type: duration` (`"120ms"`) is a plain value; it already passes through, now covered by a test.
  - `$type: cubicBezier` takes an array of exactly four finite numbers and is written `cubic-bezier(a, b, c, d)`. The first and third number (the x values) must be in [0, 1]. Anything else is an error that names the token.
  - The root `motion` is a collection name, like `dimension`: `motion.motion-duration-fast` becomes `--motion-duration-fast`, as the code syntax says.
- Reduced motion in the design system: transform, width, clip-path and top animations are removed, opacity still fades over `--motion-duration-fast`, the skeleton shimmer is off, the progress bar stays at full width and pulses in opacity over 2 s. This replaces the static 30% / 93% rule in `widget-shell.css`.
- Docs: `docs/catalog.md` (roots that are not part of a name, the two new types), `docs/design-system.md` (reduced motion), `CHANGELOG.md`.

## Capabilities

### New Capabilities

- `motion-export`: how `duration` and `cubicBezier` tokens and the `motion` collection are converted.
- `reduced-motion`: what the design system does under `prefers-reduced-motion`.

### Modified Capabilities

None.

## Impact

- `packages/catalog/tokens/export/*`, `packages/catalog/src/tokens.ts`, tests in `packages/catalog/test/`, `packages/design-system/src/styles/widget-shell.css`.
- The animations that use the tokens (widget appear and stagger, chart draw, menus, popovers, inspector, dialog) are a separate change, `widget-animations`. Until it lands the motion tokens are defined and unused, except the progress bar rule.

## Out of scope

- Navigation, chat, pages, deletion and dirty data: not decided yet.
- Editing any value of the export by hand: the designer owns them.
