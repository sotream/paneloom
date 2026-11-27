## Context

Issue #745 and its comment (designer). The illustrations are a zip on the issue (`paneloom-empty-states-light.zip`, light theme). Each coloured element carries `data-token`. Tokens generate as `--color-<token>`. The CSP is `style-src 'self'`, so the app cannot use inline `<style>` or `style` attributes. `@paneloom/design-system` is built with `tsc`, so it cannot import `?raw` the way the frontend does.

## Decisions

1. **The files are inline SVG, not `<img>`.** An `<img>` cannot read the page's CSS variables, so the drawing would not follow the theme. `Illustration` renders the markup inline.
2. **The colour rule is a mechanical swap.** In each element, `fill`, `stroke` and `stop-color` become `var(--color-<data-token>)`. `var()` in a presentation attribute is computed like CSS. A browser test checks that the computed colour of one element changes with the theme. If a supported browser ignores it, the fallback is a generated rule per token keyed on `[data-token]` in the design-system stylesheet. That is a stylesheet, so the CSP still holds.
3. **One generated module.** The `.svg` files are the files of record. A small checked-in script with no dependency turns them into `src/illustrations.generated.tsx`, one component per file. A test regenerates the module and compares it, so the two cannot drift. The same script prefixes the ids (`paneloom-07-…`), because the canvas (07) and the Ask AI panel (08) are on screen together.
4. **One EmptyState variant for Alerts.** The designer gives one Alerts empty state. The old "no alerts and no reports" text named reports, which now have their own tab. So `page=alerts` carries her text, and the second variant goes (open question 4 asks her to confirm).
5. **The animated P.** The designer says there is no P mark in `EmptyState`, and the first-run Sources state was the only place the app drew the animated P. Keeping the asset, its stylesheet, the CSP checks and the motion exception with no use would leave dead code that still has rules. The decision is therefore to remove the in-page logo and keep the README picture (`docs/images/paneloom-p-animated-*.svg`, "The README picture"). It is a feature the owner approved, so the proposal asks him first (open question 1). Its tasks are a separate group that waits for his answer. If he wants it elsewhere, the `animated-logo` delta is rewritten before that group starts, and the rest of this change does not depend on it.
6. **Dark theme.** `accent-illustration` gets `#FF6A3D` in `color.dark.json`, the value of `accent-fill` and the placeholder Figma has. The other tokens already have dark values, so the drawings work in dark as delivered. Her later dark values change only the token file.
7. **Sizes.** 01–06 are drawn at 440×240, 07 at 720×320, 08 at 240×160. In a narrower box each one scales down and keeps its ratio, so a 320 px window does not scroll sideways.

## Risks

- The zip may hold metadata, `<title>` elements or style attributes. The script removes `<title>`, `<desc>` and `<metadata>`. It refuses (fails) on a `style` attribute, a `<style>` element, a script or an external reference, so a file like that is fixed by hand and the change noted in the pull request.
