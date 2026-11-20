Implementation starts only after the owner approves this change and the lead says so. Each group is one commit with no AI attribution and no real credential. A separate tester agent writes group 5 from these specs after the features merge; a bug it finds is an `it.fails("BUG: ...")` test. Items marked **WAITING for the token export** are not started until the designer's next whole token export is committed (a pull request that only replaces `packages/catalog/tokens/export/`); nothing in that folder is edited by hand. The Figma nodes are in `design.md`.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks and deltas, approved by the owner

## 2. Design system (group 1 of the work)

- [x] 2.1 `Logo` (`Logo.tsx`, export from `index.ts`): `type="full" | "mark"` from her two SVGs (the light file's geometry); the dark parts `currentColor`, the red part `#D4401A` in both themes; `role="img"` and `aria-label="Paneloom"`; no id, no `<style>`, no `style` attribute; the height comes from the caller. Stories in light and dark for both types; a unit test for the name, the colours (computed in both themes) and the two types. Needs no token: not held back.
- [ ] 2.2 `Button` and `PasswordField` `size="l"` (`--size-control-l`, 40 px); `PasswordField` gets an explicit `size="m"` default with an unchanged look; stories for `l`; tests for the heights. **WAITING for the token export** (`size-control-l`); the component may be written against the token name and merged once the export has landed.
- [ ] 2.3 The `display` style (Geist Medium 44/52, tracking -2 %) as a class in the design-system typography; used by the sign-in headline only. **WAITING for the token export** (`display`).
- [ ] 2.4 Hover on all controls over `--motion-duration-hover` with `--motion-ease-standard`, in place of `--motion-duration-fast`, for the components listed in `design.md` decision 4 (the rule in `styles/motion.css` and the files with their own hover transition). Press, focus ring, selected and open keep `fast`. Update the comment in `motion.css`, the tests that pin the fast duration for hover, and `docs/design-system.md`. **WAITING for the token export** (`motion-duration-hover`).
- [x] 2.5 `:autofill` styled as `surface-default` on `TextField` and `PasswordField` (no yellow or blue fill, both themes); the focus style (`accent-fill` border and `accent-wash` ring, `fast`) checked on `PasswordField`; the eye icon cross-fade (`eye` and `eye-off`, `fast`) and `aria-pressed`; the `loader-circle` icon if not yet in `icons.tsx`.
- [x] 2.6 `docs/design-system.md`: `Logo`, `size="l"`, `display`, the hover duration; the rows of the table updated.
- [x] 2.7 Through `heavy.sh`, with `A11Y_BROWSER` set: `pnpm check`, `pnpm --filter @paneloom/storybook a11y`, and the layout suite.

## 3. Sign-in page (frontend)

- [x] 3.1 `screens/sign-in/constants.ts`: the radii 20 and 12, the thread opacities (0.28 to 0.6 and 0.22), the durations 700, 800, 850 and 950 ms, the card width `clamp(404px, 39vw, 560px)` and the compact maximum 440, the breakpoint 840, the scale 1.3. One module; no token.
- [x] 3.2 `screens/sign-in/threads.ts`: the SVG generator with a fixed seed (40 longitudinal threads in `series-1` to `series-6`, cross threads, the accent thread and its dot), the end computed from the card's edge, the final frame for the compact view and for reduced motion. A unit test: same seed, same string; counts; opacities in range.
- [x] 3.3 Layout: the canvas (forced dark), the card, the form with `PasswordField size="l"` and `Button size="l"`, the compact view below 840, the footer lines, the compact logo block. Tokens for every other measure.
- [x] 3.4 States: Dark, OIDC, token not accepted (field `error` and its line), session ended (info `Notice`), server unreachable (error `Notice`, field not red, token kept, same button retries), another failure ("Something went wrong. Try again."). `NoAccess` as in "The No access screen" with "Signed in as <label>" from the session (`/api/v1/session` or the cookie session's label; no footer without one).
- [x] 3.5 Field behaviour: show and hide with `aria-pressed` and focus kept, the Caps Lock line, busy ("Signing in…", spinner, `aria-busy`, no second submit), `role="alert"`, the token selected on error, error cleared on edit, trimming, autofill.
- [x] 3.6 Motion: the table of `design.md` through CSS or the Web Animations API with no inline `style` attribute; start after `document.fonts.ready`; Geist preloaded in `index.html` (self-hosted, `crossorigin`); the success transition ("Opening your dashboards…" in a `status` element); reduced motion with the final frame and a `fast` fade only; compact motion (form only).
- [x] 3.7 The notice from the address: read `?notice=` (closed list), show the `Notice`, remove it with `history.replaceState`; ignore anything else. The mapping table is a client constant.
- [x] 3.8 The implementer's tests: the texts, both modes, the states, the notices (valid and invalid), the token not in the DOM, the width switch at 839 and 840. `docs/ui.md` describes the screen.

## 4. OIDC redirect (backend)

- [x] 4.1 `auth/oidc.ts`: every refusal of the callback (cookie, state, `code`, provider `error`, token exchange failure, ID token or `nonce` not accepted) clears the login cookie and answers `302` to `/?notice=oidc_failed`; remove the `page` helper and the HTML. The log line stays and holds no input. The login page's CSP header is no longer needed for the callback.
- [x] 4.2 The implementer's tests: the existing forged-callback tests expect `302` and the `Location`, no session cookie, the cleared login cookie, no echo (an `error_description` with a marker string does not appear in the `Location`, the body or the log). `docs/api.md` for the `/auth/callback` answers.

## 5. Header logo

- [x] 5.1 `App.tsx`: `Logo type="full"` in the `AppNav` logo slot (a link with the accessible name "Paneloom" only); remove `BrandP` and the `.brand` text and styles, and the unused import of the static P in `ui/index.tsx`. `paneloom-p.svg` stays in the repository (its hash is pinned by `animated-logo`).
- [x] 5.2 Update the tests of the implementer that look for `.brand-p` or the text "Paneloom" in the bar (`paneloom-logo.test.tsx` and the top-bar tests); the header holds one image named "Paneloom".

## 6. Tests by the tester (black-box, from these specs)

- [x] 6.1 Layout, in both themes, at 1440, 1024, 839, 390 and 320 px: the card width (560, 404, compact), the margins, the form width (340), the 839/840 switch, no horizontal scroll, the compact block (logo 20 high, no subtitle, 24 gap), the canvas dark in the light theme, threads absent to the right of the card.
- [x] 6.2 Texts and states: every sentence of the specs, exactly; OIDC; token not accepted (field `error`, `role="alert"`, the token selected); session ended; server unreachable (field not red, token kept, same button retries); No access with and without a label.
- [x] 6.3 Field behaviour: focus ring colours, show and hide (`aria-pressed`, focus kept), Caps Lock line, busy state (spinner, "Signing in…", `aria-busy`, one request), error cleared on edit, trimming, autofill background.
- [x] 6.4 Motion: the start times and durations of the table (read from the animations), the start after `document.fonts.ready`, the success transition, the compact view moves only the form; reduced motion shows the final frame at once with no transform animation, before and after sign-in. Run with `A11Y_BROWSER` set, so the browser suites do not skip.
- [x] 6.5 OIDC notices against the fake issuer: each refusal is a `302` to `/?notice=oidc_failed` with no echo, the screen shows the sentence and removes the query; unknown and repeated `notice` values are ignored.
- [x] 6.6 The header `Logo`: one image named "Paneloom", the dark parts `text-default` and the red `#D4401A` in both themes, no `.brand-p`.
- [x] 6.7 Accessibility: one `h1`, `main`, labels, the tab order (field, eye, "Sign in"), contrast at least 4.5:1 for the text on both canvases in both themes, no focus in the threads. Security: the token is not in the DOM (except the input's value), the URL, `localStorage` or the console; the notice list is closed.
- [x] 6.8 Tester lines that change (left to the tester): the tests that expect `400` or `401` HTML from the callback, and any that look for `.brand-p` or the old sign-in texts ("The server could not be reached.", "Ask an administrator").

## 7. Docs and checks

- [ ] 7.1 `CHANGELOG.md` under Unreleased: the new Sign in screen, the OIDC notices (the callback now redirects), the `Logo` in the header, `size="l"` and the hover duration.
- [ ] 7.2 `docs/ui.md` and `docs/design-system.md` as in groups 2 and 3; `docs/api.md` as in group 4.
- [ ] 7.3 `pnpm check` is green, and the WAITING items are ticked only after the token export has landed.
