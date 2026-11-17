## Why

The designer sent the static P and a new favicon (her message of 2026-11-17). The static P belongs next to the text "Paneloom" in the top bar; the animated-logo spec forbids any logo there, so that requirement changes.

## What changes

- The top bar shows her static `paneloom-p.svg`, inlined once, `currentColor` (`text-default`), hidden from assistive technology, beside the text "Paneloom" (the text stays the name).
- `public/favicon.svg` is her new `favicon.svg` (it follows the browser's light/dark through its own inline `<style>`; the static server sends no CSP on it, so that works).
- Her `paneloom-p-light.svg` and `-dark.svg` are kept in `docs/images/` for a place that needs an `<img>`.
- All four files are byte for byte hers (SHA-256 in the spec).

## Impact

Capability `animated-logo`: one MODIFIED requirement (the top bar is no longer forbidden for the static P) and one ADDED. Capability `app-shell`: one MODIFIED requirement (the `c2pa` namespace name in her file is allowed next to the SVG one). The animated logo stays the first-run state only. No change to the CSP or to `static.ts`.
