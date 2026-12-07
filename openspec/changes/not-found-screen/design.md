## Context

Issue #907 (https://github.com/sotream/paneloom/issues/907) by the designer; Figma `PTD-Components`, page Dashboards & Sources: a wrong address 883-7782, a dashboard 883-8262, a source 883-8630 (the dark screens are to the right). Today `NotFound.tsx` shows a heading and "Go to Dashboards"; `Dashboard.tsx` shows "Dashboard not found" for a `404` and `NotFound` for `gone`; `SourceOverview.tsx` shows "Source not found" and "Back to sources". `sectionOf` in `topbar.tsx` already gives no section to `not-found`, Dashboards to every dashboard route and Sources to every source route, so item 3 of the issue holds by route and needs a test, not new logic.

## Decisions

### Her decisions (issue #907, "Decision / Why / Rejected")

- **Decision:** "deleted" and "no access" are one screen. **Why:** a person without access must not learn that the dashboard exists; the API answers the same for both. **Rejected:** a separate "No access" screen in the app. Source: #907.
- **Decision:** the button is secondary. **Why:** "New dashboard" in the bar is already primary. **Rejected:** primary. Source: #907.

### Other items of the issue taken as specified (no Decision block; Rejected: none stated)

- All three use `EmptyState` with the new illustration `paneloom-09` (attached to the issue, 440 × 240, colours from tokens) and one secondary button; the texts of her table, verbatim; the second sentence on a new line; the `AppNav` selection; the `gone` case shows the dashboard text (items 1 to 4).

### Engineering decisions

- **`paneloom-09.svg` follows the rules of the other illustrations** (`illustrations`): her file with the colours replaced by `var(--color-<token>)` and a `data-token`, ids prefixed `paneloom-09-`, `aria-hidden`. The attached file is taken from the issue; the implementer checks it against the "Nothing in an illustration loads or runs" rules before adding it. The requirement "The illustration files" keeps its scenario names ("Eight files", "Ids do not collide", "Opacities are kept"); "Eight files" now lists nine, and the name is renamed when the spec is next rewritten.
- **One screen component** `NotFound` takes a `kind` (`page`, `dashboard`, `source`), and the three call sites use it. It is a `Screen` of the list kind (the `h1` is the visually hidden title and takes focus) with an `EmptyState` below it, as the empty Dashboards page does; the visible heading is the `EmptyState` heading with the same words. No new design-system component.
- **The line break** is two block lines in the `EmptyState` body (the body takes children), not a `<br>` inside one sentence, so a translation or a screen reader sees two sentences.
- **The `gone` case** reuses the dashboard `kind`, so the two paths (a `404` on load, `gone` while open) cannot differ again.
- **Nothing distinguishes deleted from no access.** The frontend maps every `404` of the dashboard or source read to the same component and never reads the error body.
- **Spec drift fixed:** `app-shell` said "Go to Build" while the code said "Go to Dashboards"; both are replaced by her "Go to dashboards".

## Designer answers (7 Dec)

- Apostrophe (#907): **Decision:** the typographic ’. **Why:** one style across the app. **Rejected:** the straight one, it was a slip in her text. The spec writes "Can’t" and "don’t".
- Illustration (#907): yes, nine files (`paneloom-01` to `paneloom-09`).

## Open questions

- The attached `paneloom-09` is read from the issue by the implementer; if it has a colour with no token, the designer is asked (as in #745) before a token is added.
