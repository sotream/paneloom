## Why

The designer handed off the Sign in screen on 20 November (Figma "Sign in — screens", the working version "Sign in · A v3 · loom"). The code's sign-in is a plain `Screen` with a form (`screens/SignIn.tsx`), the "No access" screen is a paragraph and a link, and the OIDC callback answers bare HTML (`auth/oidc.ts`, the `page` helper). The designer also wants her Logo SVG in the app header in place of "P + text", and asked three questions (threads, OIDC error pages, header logo). The owner approved the scope and the answers. This change records the screen, its states, its motion, the OIDC notices, the `Logo` and the design-system pieces, and splits what can be built now from what waits for her next whole token export.

## What changes

1. **The Sign in page** (new capability `sign-in-page`): the layout at 840 px and wider (dark canvas with threads, a card with the form) and the compact view below it; the form, every state (Dark, OIDC, token not accepted, session ended, server unreachable, No access), the field behaviour, the motion, the success transition and reduced motion.
2. **Threads**: one client-side SVG generator with a fixed seed, used for the animated full view and the static compact view.
3. **OIDC failures lead to the sign-in screen** with a fixed notice code (`?notice=session_ended` or `?notice=oidc_failed`) instead of bare HTML. Modified: `oidc-login` "Login and callback".
4. **Header logo**: the designer's SVG as the design-system `Logo` (`type="full" | "mark"`) replaces `BrandP` and the text "Paneloom" in the app header. Modified: `animated-logo` "Where it must not be" and "The static P and the favicon".
5. **Design system**: `Logo`; `size="l"` (40 px) on `Button` and `PasswordField`; hover on all controls over `motion-duration-hover` (260 ms, `standard`). `display`, `size-control-l` and `motion-duration-hover` come in her next whole token export: those tasks are **WAITING for the token export**.
6. **App shell sign-in**: the texts of the app's sign-in requirement change to the new ones. Modified: `app-shell` "Sign-in and session".

Not in scope: the Share components she listed (Combobox, ComboboxMenu, MenuSection, MenuMessage, Radio, RadioOption, GrantRow, `Dialog type=share`, the icons `search`, `user`, `users`, `key-round`; they belong to the Share change), and the variants A v1, A v2 and B.

## Capabilities

### Added Capabilities

- `sign-in-page`: the screen, its states and motion, the notices, the `Logo`, the design-system pieces.

### Modified Capabilities

- `app-shell`: "Sign-in and session" (whole).
- `oidc-login`: "Login and callback" (whole).
- `animated-logo`: "Where it must not be" and "The static P and the favicon" (whole).

## Impact

- **Design system:** `Logo`, `Button` and `PasswordField` `size="l"`, the hover transition lists (`styles/motion.css` and the files that carry their own hover transition), stories in both themes, `docs/design-system.md`. The designer checks the built app after the merge.
- **Frontend:** `screens/SignIn.tsx`, `screens/NoAccess.tsx`, `App.tsx` (header, notice from the URL), a new `screens/sign-in/` folder (threads generator, constants, styles), `ui/index.tsx` (`BrandP` goes), the Geist preload in `index.html`, `docs/ui.md`.
- **Backend:** `auth/oidc.ts` (redirects instead of pages), `docs/api.md`.
- **Tokens:** none edited. `packages/catalog/tokens/export/` changes only by her whole export.
- **Docs:** `CHANGELOG.md`.
