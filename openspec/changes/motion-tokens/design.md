## Context

Same situation as `add-dimension-export`: in Figma the collection is `motion` and the variables are `motion-duration-fast`, so the code syntax is `var(--motion-duration-fast)`. The converter uses the file root as the first part of the name, which would give `--motion-motion-duration-fast`.

## Decisions

1. **Drop the root `motion` only**, with the same constant that drops `dimension` (a set of two roots). The code syntax check stays strict and guards the rule.
2. **`cubicBezier` is a composite value** (an array), so it is its own kind in the converter, not a plain token. An alias to it is allowed as a plain `var()`; a `cubicBezier` field cannot be an alias itself (the export has none).
3. **Validation is strict.** Exactly four numbers, all finite, x values in [0, 1] (CSS ignores a curve whose x is outside the range, so the animation would silently become `ease`). The y values are free (overshoot is legitimate).
4. **`duration` needs no code.** A string such as `120ms` is a plain value; a test pins it so a later change does not break it.
5. **Reduced motion keeps opacity.** Removing every animation would make state changes jump; the designer's rule is that a fade is not motion in the vestibular sense. Only transform, width, clip-path and top are removed. The fade runs over `--motion-duration-fast`.
6. **The indeterminate progress bar.** Without movement there is no sign of progress, so it is drawn at full width and its opacity pulses over 2 s. This replaces the static 30% bar the current rule shows.

## Risks

- Until `widget-animations` lands, only the progress bar uses the tokens; the rest is defined and unused.
- A future token type (`transition`, `strokeStyle`) fails loudly at the converter, as before.
