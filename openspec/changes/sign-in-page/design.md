## Context

Written on `main` (55d97959) from the designer's hand-off of 20 November (a read-only copy in Ukrainian; this text is the English record) and the code as it is. Nothing in Figma was edited. No screenshot is committed.

Figma nodes for the coder (file "Sign in — screens"):

| Node | What |
| --- | --- |
| `522:14900` | "Sign in · A v3 · loom · Light · 1440", the working version |
| `524:14915` | frame "Sign in — states" (Dark, OIDC, token not accepted, session ended, No access) |
| `537:15131` | "Sign in · loom · Compact · Light · 390" |
| `535:14984` | server unreachable |
| not built | A v1, A v2 and B, which lie next to the working version |

Her motion prototype (an artifact page) has Replay, Slow ×3, Dark, Reduced motion and OIDC; the token "wrong" gives the error, any other token signs in. Figma has no motion, so the timings come from the prototype. The compact view turns on at a window of 839 px and below. The logo files are `paneloom-logo-light.svg` and `paneloom-logo-dark.svg` (viewBox 593.209 × 112.612, `role="img"`, `aria-label="Paneloom"`; the dark parts `#17181A` in light, the red part `#D4401A` in both).

The idea she gave: Paneloom is panel plus loom. The left of the screen is a dark canvas with threads in the data-palette colours; on the left they run in disorder, on the right they weave into an even fabric. One accent thread runs from the disorder to a dot. It illustrates the headline "Every number, traceable." The card with the form lies on the canvas at the right.

## What exists today

| Item | Code | This change |
| --- | --- | --- |
| Sign in | `screens/SignIn.tsx`: `Screen`, a `Notice tone=error` for every error, `PasswordInput`, `Button` | the new screen |
| Errors | 401 "That token was not accepted." in a `Notice`; status 0 "The server could not be reached."; else "Something went wrong. Try again." | the token error is under the field; "server unreachable" is a `Notice` with a retry sentence and does not turn the field red |
| No access | `screens/NoAccess.tsx`: "…Ask an administrator to give you access." and a link "Sign out" | her text ("Ask an admin"), a secondary `size=l` button, the footer "Signed in as <label>" |
| Header | `App.tsx:223`: `BrandP` and the text "Paneloom" | `Logo type="full"` |
| OIDC failure | `oidc.ts:139,160,172`: `page(reply, 400 or 401, "Sign-in failed.")`, bare HTML | a `302` to `/?notice=oidc_failed` |
| Session ended | `App.tsx:149`: `ended` gives the text | same sentence, in an info `Notice`; also reachable by `?notice=session_ended` |

## Decisions

1. **Threads are generated in the client.** One module (`screens/sign-in/threads.ts`) builds the SVG from a fixed seed (a small seeded generator, about 80 lines), so the picture is the same as in Figma. The same code draws the full view (animated) and the compact view (its final frame, static, scale 1.3). A static SVG with CSS variables was the other option; the generator wins because the thread end is computed from the real card edge. Reduced motion renders the final frame with a short fade only. The animation starts after the font is ready (`document.fonts.ready`); Geist is preloaded (`<link rel="preload" as="font">`, self-hosted, no CDN).
2. **OIDC failures redirect.** Instead of bare HTML the callback redirects (`302`) to `/?notice=<code>`. The code is from a closed list and is mapped on the client to a fixed sentence; the server never puts provider text, an error description or any input into the URL. A query and not the hash, because the hash carries the app's routes (`#/sources`). The client reads the code once, shows the notice and removes it from the address (`history.replaceState`). Mapping of the existing failures:
   - no login cookie, an expired login cookie, a missing or mismatched `state`, a missing `code`, and the provider's `error` parameter (for example `access_denied`): `oidc_failed`;
   - the token endpoint failing, or the issuer's answer not accepted (a bad ID token, a `nonce` mismatch): `oidc_failed`;
   - an ended app session: `session_ended`. The app already shows "Your session ended. Sign in again." from its own state when the API answers 401; the code is the same sentence arriving by URL (a link or a redirect). The callback itself never emits `session_ended`.
   The one log line of the callback stays (`sign-in refused`, no person data).
3. **Header logo is the `Logo`.** `type="full"` in the app header; `type="mark"` for a place with room for the P only. The dark parts are `currentColor` (`text-default`), the red part is `#D4401A` in both themes. The accessible name stays "Paneloom": the SVG has `role="img"` and `aria-label="Paneloom"`, and there is no second text. `BrandP` and the `.brand` text go. The favicon and docs files of "The static P and the favicon" stay; `paneloom-p.svg` stays in the repository (its hash is pinned) but the bar no longer uses it.
4. **Design-system pieces.** `Logo`, `size="l"` and the hover duration are coded by us. `display` (Geist Medium 44/52, tracking -2 %), `size-control-l` (40) and `motion-duration-hover` (260 ms, with `standard`) arrive in her next whole export; nothing is hand-edited in `packages/catalog/tokens/export/`. Tasks that need them are marked **WAITING for the token export**; the rest is not held back. `size="l"` is on `Button` and `PasswordField`; the others stay `size="m"` with an unchanged look. Hover on all controls uses `motion-duration-hover` and replaces "hover = fast". Components whose hover changes: `Button`, `IconButton`, `NavItem`, the `Tabs` tab, `SegmentedControl`, `FilterTrigger`, `FilterOption`, the menu rows of `FilterSelect` and `FilterMultiSelect`, `Menu` items, the `DateFilterPopover` presets, `CalendarDay`, `DayPicker` toggles, the table header buttons, `ChatSummary` rows, `AccountButton`, `Switch`, `TextField` and `PasswordField` frames, the `DashboardCard` thumbnail and the `WidgetShell` border. Press, focus ring, selected and open states keep `fast`. The coder lists the final set from the rule in `styles/motion.css` and the files that carry their own hover transition (`app-nav.css`, `alerts.css`, `cards.css`, `chat.css`, `dialog.css`, `form.css`, `icon-motion.css`), and updates the design-system tests that pin the fast duration for hover.
5. **Constants outside tokens.** The radii 20 (canvas) and 12 (card), the thread opacities (0.28 to 0.6 and 0.22), the brand durations 700, 800, 850 and 950 ms, the card width `clamp(404px, 39vw, 560px)` and its compact maximum 440, the breakpoint 840 and the compact scale 1.3 are named constants in one module of the page (`screens/sign-in/constants.ts`). They are not tokens; the designer named this as a conscious exception. Every other measure uses a token.
6. **Out of scope.** The Share components she listed, and the variants A v1, A v2 and B.

## The picture

- **Full view (840 px and wider).** The canvas is dark, fills the frame with a 16 px margin and radius 20. Dark is forced for it (the colour and data collections), so the logo, the text and the threads take the dark values in either theme. 40 longitudinal threads in `series-1` to `series-6`, each with its own opacity 0.28 to 0.6 from the generator; cross threads in `text-subtle` at 0.22; the accent thread in `accent-fill`, 2.5 px, opaque, with a dot at its end. The threads go under the card and are cut 30 px past its left edge; there are none to the right of the card. The end is computed from the real card edge.
- **Compact view (below 840 px).** The same picture, static, at scale 1.3 (stroke 1 and 2.5), centred under the card: x 404 of 808 on the card's horizontal centre, the middle of the bundle on its vertical centre. The threads do not straighten after sign-in.

## Layout measures (full)

- Card: width `clamp(404px, 39vw, 560px)`, full height, `surface-default`, radius 12. Page margins: top, right and bottom 48 (16 edge plus 32), left 16. Inner padding at least 32 at the sides.
- Form: flexible, at most 340 wide; on a 404 card exactly 340. Order: "Sign in" (`page-title`), the subtitle, "Access token" (`PasswordField size=l`), 24 gap, "Sign in" (`Button` primary `size=l`), the footer.
- At the 840 boundary a card with the minimum padding (404) would overlap the headline "Every number,"; this is why the compact view starts at 839 and below.

## Compact measures

- Logo 20 high (dark parts `text-default`); 12 (`space-3`) under it "Every number, traceable." in `page-title`; no subtitle; 24 (`space-6`) to the form; "Sign in" in the form becomes `title` (14/20).
- Card: full width, at most 440, padding 32 (`space-7`), radius 12, centred on the canvas (16 margin, radius 20). Page: 48 top and bottom, 32 at the sides.
- Motion: only the form elements appear, the logo block first.

## Motion table (one play of about 3.2 s, no loop)

| What | Start | Duration | Curve |
| --- | --- | --- | --- |
| Form, per element (title with subtitle, field, button, footer) | 100 ms, step `stagger` 60 ms | rise 16 px over 700 ms; opacity 120 ms later, over 850 ms | `enter` |
| Longitudinal threads, drawn left to right | 150 to 800 ms | about 1.5 to 1.9 s each | `standard` |
| Cross threads, top to bottom | median of the longitudinal fronts plus 140 ms (a wave of about 1.07 to 2.0 s) | 650 ms | `standard` |
| Accent thread | 1 600 ms | 1 200 ms | `standard` |
| "Every number,", "traceable.", subtitle | 1 900 ms, step 90 ms | rise 14 px over 800 ms; opacity 150 ms later, over 950 ms | `enter` |
| Dot at the accent thread's end | 2 800 ms | `base`, scale 0.6 to 1 | `enter` |

Success: the form leaves (`fast`, `exit`), the threads straighten in about 1.1 s, then "Opening your dashboards…" and the move to the app. Compact: the threads do not move.

## Security

The token lives only in the input's value: never in the DOM as text or attribute, never in a URL, never logged, never in `localStorage` (the rule of `app-shell` stays). The notice code is a closed list; any other value of `?notice=` is ignored. The page does not reflect provider or server text: sentences come from a client table. No third-party request (fonts and the generator are local).

## Open questions

1. The sentence for `oidc_failed` is not in the hand-off. This change proposes "Sign-in did not work. Try again." and asks the designer to confirm or give hers; it is one constant, so it does not block.
2. The subtitle of the token form is not in the hand-off text; proposed "Enter the access token from your server settings." (the coder checks node `522:14900`).
3. `NoAccess` when the account has no label: proposed to leave the footer "Signed in as <label>" out.
4. "Opening your dashboards…" is shown for the token flow only: the OIDC return is a full page load, so there is no client moment to draw it. To confirm.
5. The OIDC card says "Use your company account." as the subtitle; in the compact view the subtitle is not shown (as for the token form). To confirm.
