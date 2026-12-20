# sign-in-page Specification

## Purpose
TBD - created by archiving change sign-in-page. Update Purpose after archive.

## Requirements

### Requirement: The layout from 840 px

At a window of 840 px and wider the sign-in screen SHALL be a dark canvas with a card on it:

- the canvas SHALL fill the frame with a 16 px margin and radius 20, and SHALL always use the dark values of the colour and data collections, so the logo, the text and the threads are dark in either theme (the card follows the theme);
- the card SHALL be `clamp(404px, 39vw, 560px)` wide, the full height of the frame, `surface-default`, radius 12. The page margins SHALL be 48 at the top, right and bottom (16 edge plus 32 gap) and 16 at the left. The padding inside the card SHALL be at least 32 at the sides;
- the form SHALL be flexible and at most 340 wide, so on a 404 card it is exactly 340;
- the form SHALL hold, in order: the heading "Sign in" (`page-title`), the subtitle, the field "Access token" (`PasswordField`, `size="l"`), a 24 px gap, the button "Sign in" (`Button`, primary, `size="l"`) and the footer "Self-hosted? The token is AUTH_TOKEN in your server settings."; the blocks of the card (a Notice when shown, the heading with its subtitle, the field and the button as one group, the footer) SHALL be 32 px apart, and the field and the button 24 px apart inside their group;
- the logo on the canvas SHALL be 28 px high, its word `icon-muted` (`#B9B6AE` on the dark canvas, as the dark theme's `icon-muted`), its tips `#FA6006`, and 44 px from the top of the frame;
- the threads SHALL be a layer under the card, cut 30 px past the card's left edge, with none to the right of the card. The cut SHALL be computed from the card's real edge.

The radii, opacities, durations, widths, the breakpoint and the scale named here SHALL be defined once, as named constants in one module of the sign-in page, and not as design tokens.

#### Scenario: Card width

- **WHEN** the window is 1440, 1024 and 840 px wide
- **THEN** the card is 560 px wide (39vw is 561.6, capped), 404 px (39vw is 399, raised) and 404 px, and its height is the frame height

#### Scenario: Form width

- **WHEN** the window is 1440 px and then 840 px wide
- **THEN** the form is at most 340 px wide, and exactly 340 px on the 404 px card

#### Scenario: Margins

- **WHEN** the screen is drawn at 1440 px
- **THEN** the card is 48 px from the top, right and bottom edges of the window and 16 px from the left of the canvas frame

#### Scenario: Threads do not leave the card's right

- **WHEN** the threads are drawn at 1440 px
- **THEN** none of them is drawn to the right of the card, and they end 30 px past the card's left edge

#### Scenario: Dark canvas in the light theme

- **WHEN** the theme is light
- **THEN** the canvas background is `surface-sunken` of the dark theme, the headline is the dark theme's `text-default`, the logo's word is the dark theme's `icon-muted` (`#B9B6AE`), and the card is the light theme's `surface-default`

### Requirement: The compact view

Below 840 px (839 and narrower) the screen SHALL use the compact view:

- the threads SHALL be static: the same picture at scale 1.3 (stroke 1 and 2.5), centred under the card, with x 404 of 808 on the card's horizontal centre and the middle of the bundle on its vertical centre. They SHALL NOT straighten after sign-in;
- the dark canvas (16 px margin, radius 20) SHALL stay as the background, with the card in the middle;
- the card SHALL be the full width and at most 440 wide, with padding 32 (`space-7`) and radius 12;
- the page SHALL have margins of 48 at the top and bottom and 32 at the sides;
- the card SHALL open with a block: the `Logo` 28 px high (its word `icon-muted`, the tips `#FA6006`), 12 px (`space-3`) under it "Every number, traceable." in `page-title`; the subtitle SHALL be shown under the heading, as in the full view; the block SHALL be 32 px above the form;
- "Sign in" in the form SHALL be the `title` style (14/20);
- only the form elements SHALL appear in motion, the logo block first.

#### Scenario: 839 and 840

- **WHEN** the window is 839 px and then 840 px wide
- **THEN** 839 shows the compact view (the logo block, with the subtitle) and 840 shows the full layout

#### Scenario: Widths

- **WHEN** the window is 390 and 320 px wide
- **THEN** the card is the width of the window less 64 px (up to 440), has padding 32, there is no horizontal scroll, and the form's controls are fully visible

#### Scenario: Threads in the compact view

- **WHEN** the compact view is shown, and after a successful sign-in
- **THEN** the threads are the same picture at scale 1.3, centred as stated, and do not move

#### Scenario: The block above the form

- **WHEN** the compact view is shown
- **THEN** the logo is 28 px high, "Every number, traceable." is 12 px under it in `page-title`, the form is 32 px under the block, and the heading "Sign in" is 14/20

### Requirement: Threads

The threads SHALL be drawn by one client-side SVG generator (one module) with a fixed seed, so the picture is the same as the designer's. The generator SHALL be used for both the full view (animated) and the compact view (its final frame). The picture SHALL have:

- 40 longitudinal threads in `series-1` to `series-6`, each with its own opacity from 0.28 to 0.6;
- cross threads in `text-subtle` at opacity 0.22;
- one accent thread in `accent-fill`, 2.5 px wide, with no opacity, with a dot at its end;
- threads in disorder at the left and an even weave at the right, with the accent thread running from the disorder to the dot (the illustration of the headline "Every number, traceable.").

The same seed SHALL give the same SVG, byte for byte. The SVG SHALL be `aria-hidden="true"` and take no focus, because the headline carries the meaning. It SHALL load no file and make no request. The SVG SHALL use no inline `style` attribute (the CSP blocks it); colours come from custom properties and classes.

#### Scenario: Same picture

- **WHEN** the generator runs twice with the fixed seed
- **THEN** the two SVG strings are equal, with 40 longitudinal threads, one accent thread and one dot

#### Scenario: Colours

- **WHEN** the threads are drawn
- **THEN** the longitudinal threads use only `series-1` to `series-6` with opacities in 0.28 to 0.6, the cross threads `text-subtle` at 0.22, and the accent thread `accent-fill` at 2.5 px with opacity 1

#### Scenario: Hidden from assistive technology

- **WHEN** the screen is read by an accessibility tree
- **THEN** the threads are not exposed and take no focus

### Requirement: The form and its texts

The token form SHALL read exactly:

- heading: "Sign in" (the one `h1` of the page);
- a subtitle under the heading, "Use the access token your admin gave you." (in the full and the compact view);
- a field labelled "Access token" (a `label` bound to the `input`);
- a button "Sign in";
- the footer "Self-hosted? The token is AUTH_TOKEN in your server settings."

The field SHALL be `type="password"` with `autocomplete="off"`. The button SHALL be disabled while the field is empty or a request is in flight.

#### Scenario: Texts

- **WHEN** the token screen is shown
- **THEN** the page has one `h1` "Sign in", a labelled input "Access token", a button "Sign in" and the footer "Self-hosted? The token is AUTH_TOKEN in your server settings."

#### Scenario: Empty field

- **WHEN** the field is empty
- **THEN** the button "Sign in" is disabled

### Requirement: States of the screen

The screen SHALL show these states:

- **Dark.** In the dark theme the whole page SHALL be dark; the canvas SHALL be `surface-sunken`.
- **OIDC.** In `oidc` mode the subtitle SHALL read "Use your company account.", there SHALL be one button "Sign in with <provider>" (the provider name from the configuration, "your identity provider" when none), and the footer SHALL read "You will come back here after signing in." There SHALL be no field.
- **Token not accepted.** After a `401` the `PasswordField` SHALL be in `error` and under it "That token was not accepted." SHALL show (`label` style, `status-error`).
- **Session ended.** A `Notice` of tone info above the form SHALL read "Your session ended. Sign in again."
- **Server unreachable.** A `Notice` of `tone="error"` above the form SHALL read "The server could not be reached. Try again in a moment." The field SHALL NOT turn red, the entered token SHALL stay, and a retry SHALL be made with the same button "Sign in".
- **Any other failure** of the sign-in call SHALL keep the code's text "Something went wrong. Try again." in the same `Notice` position (`tone="error"`), with the field not red.
- **No access.** See "The No access screen".

The notice and the field error SHALL NOT show together: a new submit clears both.

#### Scenario: OIDC

- **WHEN** the mode is `oidc` and the provider is "Acme"
- **THEN** the subtitle is "Use your company account.", the one button reads "Sign in with Acme", the footer is "You will come back here after signing in.", and there is no password field

#### Scenario: Token not accepted

- **GIVEN** the server answers `401`
- **WHEN** the person signs in
- **THEN** the field is in `error` (`aria-invalid="true"`), "That token was not accepted." shows under it, and no Notice shows

#### Scenario: Session ended

- **WHEN** the app returns to the screen after a `401` from a later call
- **THEN** the info Notice "Your session ended. Sign in again." shows above the form

#### Scenario: Server unreachable

- **GIVEN** the network call fails (status 0)
- **WHEN** the person signs in with `T`
- **THEN** the error Notice "The server could not be reached. Try again in a moment." shows above the form, the field is not in `error`, the field still holds `T`, and the same button "Sign in" is enabled

#### Scenario: Dark

- **WHEN** the theme is dark
- **THEN** the page, the card and the canvas use the dark values, and the canvas is `surface-sunken`

### Requirement: The No access screen

A person who is signed in and has no role SHALL see the same canvas and card with:

- the heading "No access" (the one `h1`);
- the line "Your account is signed in, but it has no role in Paneloom. Ask an admin to give you access.";
- a button "Sign out" (secondary, `size="l"`, a native `button`, not a link) that signs out as the account menu does: `POST /auth/logout` with the session's CSRF value (see `oidc-login`, "Sign-out is POST only"; the value comes from the `no_access` answer, see `roles`), then the app loads `/` on success. A `401` or `403` counts as signed out and the app loads `/`. On a `5xx`, any other answer, or a network error, the app SHALL NOT load `/`, SHALL stay on this screen and SHALL show the `Notice` of `tone="error"` "Sign-out did not complete. Try again." in the card above the heading, with "Sign out" still available. It SHALL NOT be a link to `/auth/logout`, and the app SHALL NOT send a `GET` to `/auth/logout`;
- the footer "Signed in as <label>", where the label is the person's label from the session. When there is no label the footer SHALL NOT be shown.

#### Scenario: Texts

- **WHEN** a signed-in account has no role and the label "Maria Ivanova"
- **THEN** the screen shows "No access", the line above, a secondary "Sign out" button and "Signed in as Maria Ivanova"

#### Scenario: Sign out

- **WHEN** the person presses "Sign out"
- **THEN** the app sends one `POST /auth/logout` carrying `x-paneloom-csrf` and no `GET` to `/auth/logout`, the session cookie is cleared, and the app then shows the sign-in screen

#### Scenario: Sign-out fails

- **GIVEN** `POST /auth/logout` answers `503`
- **WHEN** the person presses "Sign out"
- **THEN** the app does not load `/`, the heading "No access" stays, the Notice "Sign-out did not complete. Try again." (`role="alert"`) shows above it and "Sign out" can be pressed again

### Requirement: Field behaviour

The `PasswordField` and the button SHALL behave as follows.

- **Focus.** A focused field SHALL have a `border` of `accent-fill` and a ring of `accent-wash`, changing over `fast`.
- **Show and hide.** An eye button inside the field SHALL switch the token between hidden and shown. It SHALL carry `aria-pressed`, the icon SHALL be the eye of `PasswordField` (one `eye` with a slash that is drawn when the token is shown and erased when it is hidden, over `fast`), and keyboard focus SHALL stay in the field (the button does not take focus away on a pointer press).
- **Caps Lock.** While the field has focus and Caps Lock is on, the line "Caps Lock is on." SHALL show under it. It SHALL go when the field loses focus or Caps Lock turns off.
- **Busy.** While the request runs the button SHALL show the `loader-circle` spinner (one turn per second) and the label "Signing in…", and the form SHALL carry `aria-busy="true"`. The button SHALL NOT take a second submit.
- **Error.** On a `401` the field SHALL be in `error`; the error text SHALL appear with a 4 px shift (`base`, `enter`) and carry `role="alert"`. The token SHALL be selected, so typing replaces it. The field SHALL NOT shake.
- **Cleared on edit.** The error SHALL go as soon as the person edits the field.
- **Trimming.** Spaces at the start and end of the token SHALL be cut before sending.
- **Autofill.** Browser autofill SHALL stay allowed (no `autocomplete` trick); the `:autofill` state SHALL be styled as `surface-default`, so no yellow or blue fill shows in either theme.
- **Hover.** A control's hover SHALL use `motion-duration-hover` with `standard`.

#### Scenario: Focus ring

- **WHEN** the field gets keyboard focus
- **THEN** its border computes to `accent-fill` and a ring of `accent-wash` shows

#### Scenario: Show and hide keeps focus

- **GIVEN** focus is in the field
- **WHEN** the eye button is pressed by the pointer and then by Space after Tab
- **THEN** `aria-pressed` toggles, the input `type` toggles between `password` and `text`, the icon changes, and after the pointer press `document.activeElement` is still the input

#### Scenario: Caps Lock

- **WHEN** the field has focus and a key event reports Caps Lock on
- **THEN** "Caps Lock is on." shows under the field; when focus leaves, it goes

#### Scenario: Busy

- **GIVEN** the session call has not answered
- **WHEN** the person submits
- **THEN** the button reads "Signing in…" with a spinner, the form has `aria-busy="true"`, and a second press sends nothing

#### Scenario: Wrong token

- **WHEN** the call answers `401`
- **THEN** the field is in `error`, "That token was not accepted." has `role="alert"`, the token text in the input is selected, and the form does not move sideways

#### Scenario: Error clears on edit

- **GIVEN** the error shows
- **WHEN** the person types one character
- **THEN** the error text and the `error` state are gone

#### Scenario: Trimming

- **WHEN** the person submits "  T  "
- **THEN** the body of `POST /auth/token-login` is `{ "token": "T" }`

#### Scenario: Autofill

- **WHEN** the browser autofills the field
- **THEN** the field's background computes to `surface-default` in both themes

### Requirement: Motion

The screen SHALL play one entrance of about 3.2 s with no loop, on the full view, with these timings (the designer's prototype). All lengths are in milliseconds unless written as seconds.

| What | Start | Duration | Curve |
| --- | --- | --- | --- |
| Form, per element (heading with subtitle, field, button, footer) | 100, step `stagger` 60 | rise 16 px over 700; opacity starts 120 later and lasts 850 | `enter` |
| Longitudinal threads, drawn left to right | 150 to 800 | about 1.5 to 1.9 s each | `standard` |
| Cross threads, top to bottom | the median of the longitudinal fronts plus 140 (a wave about 1.07 to 2.0 s) | 650 | `standard` |
| Accent thread | 1 600 | 1 200 | `standard` |
| "Every number,", "traceable.", subtitle | 1 900, step 90 | rise 14 px over 800; opacity starts 150 later and lasts 950 | `enter` |
| Dot at the accent thread's end | 2 800 | `base`, scale 0.6 to 1 | `enter` |

The animation SHALL start only when the font is ready (`document.fonts.ready` has resolved) so the headline does not jump. Geist SHALL be preloaded (`<link rel="preload" as="font" crossorigin>` of the self-hosted file, no CDN). The durations 700, 800, 850 and 950 SHALL be the named constants of the page; `fast`, `base`, `stagger`, `enter`, `exit` and `standard` SHALL be the motion tokens. In the compact view only the form elements SHALL animate (the logo block first). The animation SHALL be driven by CSS or the Web Animations API, with no inline `style` attribute in the markup.

#### Scenario: Timings

- **WHEN** the full view starts
- **THEN** the first form element starts at 100 ms and the next at 160, 220 and 280 ms; the accent thread starts at 1 600 ms and lasts 1 200 ms; the headline lines start at 1 900, 1 990 and 2 080 ms; the dot starts at 2 800 ms with scale from 0.6 to 1

#### Scenario: After the font

- **GIVEN** `document.fonts.ready` has not resolved
- **THEN** no entrance animation has started, and it starts after the promise resolves

#### Scenario: Compact motion

- **WHEN** the window is 390 px wide
- **THEN** the threads do not animate and only the logo block and the form elements appear, the logo block first

### Requirement: Success transition

On a successful sign-in with a token, on the full view, the form SHALL leave (`fast`, `exit`), the threads SHALL straighten in about 1.1 s, then the text "Opening your dashboards…" SHALL show and the app SHALL open. In the compact view the threads SHALL NOT move; the form leaves and the text shows. The text SHALL be in a live region (`role="status"`). The OIDC return is a full page load and has no transition.

#### Scenario: Token success

- **WHEN** the session call answers `200`
- **THEN** the form fades out, the threads straighten over about 1.1 s, "Opening your dashboards…" shows in a `status` element, then the app is shown

#### Scenario: Compact success

- **WHEN** the session call answers `200` at 390 px
- **THEN** the threads stay unchanged, and "Opening your dashboards…" shows before the app

### Requirement: Reduced motion

Under `prefers-reduced-motion: reduce` the screen SHALL show the final frame at once, with only a short fade (`fast`); nothing SHALL move: no rise, no drawing, no straightening, no scale. After sign-in the straightened frame SHALL show at once.

#### Scenario: Final frame

- **WHEN** the screen loads under reduced motion
- **THEN** all threads, the dot, the text and the form are in their final place at once, with no transform animation, and the fade lasts `fast`

#### Scenario: Sign in under reduced motion

- **WHEN** the token is accepted under reduced motion
- **THEN** the straightened threads show at once and "Opening your dashboards…" shows without a movement

### Requirement: OIDC failures lead to the sign-in screen

The sign-in screen SHALL accept a notice code in the query of the address: `/?notice=session_ended` and `/?notice=oidc_failed`. The list SHALL be closed; any other value, a repeated key or a value of another shape SHALL be ignored. The client SHALL map the code to a fixed sentence, show it as a `Notice` above the form, and remove the query from the address (`history.replaceState`) after reading it:

| Code | Notice | Tone |
| --- | --- | --- |
| `session_ended` | "Your session ended. Sign in again." | info |
| `oidc_failed` | "Sign-in did not work. Try again." | error |

The text SHALL come only from the client table: no provider or server text SHALL be shown, put into the URL or logged by this path. The server side is in `oidc-login`, "Login and callback".

#### Scenario: Mapped codes

- **WHEN** the screen opens at `/?notice=oidc_failed` and at `/?notice=session_ended`
- **THEN** it shows the two sentences above with their tones, and the address has no `notice` afterwards

#### Scenario: Unknown code

- **WHEN** the screen opens at `/?notice=<script>`, `/?notice=x` and `/?notice=oidc_failed&notice=session_ended`
- **THEN** no Notice shows, and nothing from the value is in the DOM

### Requirement: The Logo

The design system SHALL export `Logo` with `type="full" | "mark"`, drawn from the designer's handwritten wordmark and mark (`paneloom-wordmark.svg`, `paneloom-mark.svg` of #1075):

- `full` SHALL have the viewBox `0 0 104 28` and hold the word as one `path` with `fill="currentColor"` and the two tips in `#FA6006`; `mark` SHALL have the viewBox `0 0 27 28` and hold one `path` with `fill="#FA6006"`. The orange SHALL be `#FA6006` (250, 96, 6) in both themes and SHALL NOT be a token (brand colour, not a UI role). The word's colour comes from the page: the wrapper of every `Logo` SHALL set `icon-muted` (the top bar, the compact sign-in card and the logo on the dark sign-in canvas) (the colour of an unselected nav item: `#514741` light, `#B9B6AE` dark), not `text-default`. One component serves both themes, with no second file;
- `full` is the word "Paneloom" with its two orange tips; `mark` is the handwritten P alone;
- the accessible name SHALL be "Paneloom": `role="img"` and `aria-label="Paneloom"` (one name, no duplicated text), unless the `Logo` is given `aria-hidden` by a parent that carries the name;
- it SHALL carry no `id`, no `<style>` and no `style` attribute, and make no request. Its height SHALL be set by the caller (wherever the `Logo` is drawn, `type="full"` is 28 px high, so its width is about 104 px: the top bar, the compact sign-in card and the logo on the dark canvas).

The app header SHALL show `Logo type="full"` in place of `BrandP` and the text "Paneloom", 28 px high. `BrandP` SHALL be removed from the frontend.

#### Scenario: Colours in both themes

- **WHEN** the `Logo` is drawn in the light and the dark theme
- **THEN** the word's `path` fill is `currentColor`, and with the wrapper's `icon-muted` it computes to `#514741` in light and `#B9B6AE` in dark, while the two tips are `#FA6006` in both

#### Scenario: Name

- **WHEN** the header is read by an accessibility tree
- **THEN** the logo is one image named "Paneloom", and no other element in the header repeats the text

#### Scenario: Types

- **WHEN** `type="mark"` and `type="full"` are drawn
- **THEN** `mark` has the viewBox `0 0 27 28` and one `path` of `#FA6006`, and `full` has the viewBox `0 0 104 28`, the word as one `path` of `currentColor` and the two tips of `#FA6006`

#### Scenario: The header

- **WHEN** a screen with the top bar is rendered
- **THEN** `header.topbar` holds the `Logo` 28 px high in a wrapper of `icon-muted`, no `.brand-p` and no `BrandP`

### Requirement: Design-system sizes and hover

`Button` and `PasswordField` SHALL take `size="l"`, 40 px high (`size-control-l`); the other sizes keep their look (`Button` `m` 32 and `s` 28; `PasswordField` gets an explicit `size="m"` as its default, with no change in its look). The `display` type style (Geist Medium 44/52, tracking -2 %) SHALL be available for brand moments only. Hover on all controls SHALL use `motion-duration-hover` (260 ms, `standard`) in place of `fast`; press, focus ring, selected and open states keep `fast`. The listed components of the design's hover change SHALL be stated in the stories' notes and in `docs/design-system.md`.

`display`, `size-control-l` and `motion-duration-hover` do not exist in the token export of 18 November. They SHALL come only from the designer's next whole export; nothing in `packages/catalog/tokens/export/` SHALL be edited by hand. Until then the code that needs them SHALL NOT merge with a literal value.

#### Scenario: Heights

- **WHEN** `Button` and `PasswordField` are drawn with `size="l"` and `size="m"`
- **THEN** the `l` control is 40 px high and the `m` is unchanged (32 px)

#### Scenario: Hover duration

- **WHEN** the stylesheets of the listed components are read
- **THEN** their hover transition uses `--motion-duration-hover` and `--motion-ease-standard`, and press and focus use `--motion-duration-fast`

#### Scenario: Reduced motion

- **WHEN** the preference is reduce
- **THEN** a colour or border hover change still applies (state, not movement), and a transition that moves something is off

### Requirement: Accessibility and keyboard order

The screen SHALL have one `h1` ("Sign in" or "No access"), a `main` landmark, a `label` for every field, and a keyboard order of: the field, the eye button, the "Sign in" button (in the OIDC mode only the button; in No access only "Sign out"). The threads, the dot and the `Logo` in the compact card (when decorative next to the headline) SHALL NOT take focus. Text and control colours SHALL come only from tokens, so contrast holds by token pairing: text on `surface-default` at least 4.5:1, and the caption and error lines at least 4.5:1, in both themes, including on the dark canvas. The notices SHALL be announced (`role="status"` for info, `role="alert"` for the field's error and the error Notice). The skip link SHALL work as in the rest of the app.

#### Scenario: Landmarks

- **WHEN** the screen is read by an accessibility tree
- **THEN** there is one `h1`, one `main`, and every input has an accessible name

#### Scenario: Tab order

- **WHEN** Tab is pressed from the top of the page
- **THEN** focus goes to "Access token", the show/hide button, then "Sign in", and nothing in the threads takes focus

#### Scenario: Contrast

- **WHEN** the screen is checked in light and dark
- **THEN** every text, including the footer, the Caps Lock line and the error line, has at least 4.5:1 against its background

### Requirement: The token stays out of sight

The token SHALL exist in the page only as the value of the input. It SHALL NOT be in the DOM as text or attribute, in a URL, in the notices, in a log or console output, in `localStorage` or `sessionStorage`, or in an error message. The notice codes of `?notice=` SHALL be a closed list (`session_ended`, `oidc_failed`); the page SHALL NOT reflect a provider's or a server's text.

#### Scenario: Token not in the DOM

- **WHEN** the person has typed `T`, shown it, submitted it and got an error or a success
- **THEN** `document.body.innerHTML` contains `T` in no text node or attribute (only the input's value property), `location.href`, `localStorage` and `sessionStorage` do not contain it, and the console has no line with it
