## MODIFIED Requirements

### Requirement: Account menu

The account menu SHALL be a menu button 28 px high (`size-control-s`). It SHALL have `space-1` padding at its sides and `space-1` between its parts, and it SHALL show:

- the person's initial in a 24 px circle on `surface-sunken`: the first letter of the name, upper case, in `control` and `text-muted`;
- a 16 px chevron-down.

The button's accessible name SHALL be "Account menu", with a tooltip that gives the name. The menu SHALL show the name, the role, in token mode the line "Signed in with an access token", then Settings and Sign out as menu items (no framed button). Sign out SHALL send `POST /auth/logout` with the session's CSRF value in `x-paneloom-csrf`, with `redirect: "manual"`, in both auth modes; it SHALL NOT navigate to or link to `/auth/logout`. A `302` to `/` (an opaque redirect), or a `200` with an `endSession` address, is success and the app loads `/` (or that address); so is a `401` or `403` (no session is left to end), and the app loads `/`. A `5xx`, any other answer, or a network error SHALL leave the person on the current screen with the error `Notice` "Sign-out did not complete. Try again." under the bar, above the screen, and Sign out SHALL stay available. It SHALL NOT use "static token" as a name. It SHALL open with Enter, Space or ArrowDown, move with the arrow keys, Home and End, close with Escape and return focus to its button.

#### Scenario: The initial

- **WHEN** the signed-in label is "Ariel"
- **THEN** the button shows "A", is named "Account menu" and its tooltip says "Ariel"

#### Scenario: The size

- **WHEN** the bar is measured in light and dark at 1440 and 320 px
- **THEN** the account button is 28 px high and its circle is 24 px

#### Scenario: Sign out

- **WHEN** the person chooses Sign out
- **THEN** the app sends one `POST /auth/logout` carrying `x-paneloom-csrf` (see `oidc-login`, "Sign-out is POST only"), sends no `GET` to `/auth/logout`, and on the `302` to `/` loads `/` and shows the sign-in screen, in `oidc` and in `token` mode; nothing is read from or removed from `sessionStorage` for it

#### Scenario: Sign-out fails

- **GIVEN** `POST /auth/logout` answers `500`
- **WHEN** the person chooses Sign out
- **THEN** the app does not load `/`, the screen and the bar stay, the Notice "Sign-out did not complete. Try again." (`tone="error"`, `role="alert"`) shows under the bar above the screen, and Sign out is still in the menu

#### Scenario: Other failures

- **WHEN** `POST /auth/logout` answers `429` or `404`, or the request fails with no answer
- **THEN** the same Notice shows and the app does not load `/`

#### Scenario: No session left

- **WHEN** `POST /auth/logout` answers `401` or `403`
- **THEN** the app loads `/`, shows the sign-in screen and no Notice

#### Scenario: Retry

- **GIVEN** the Notice is shown
- **WHEN** the person chooses Sign out again and the server answers `302`
- **THEN** the request carries the same `x-paneloom-csrf` value, the Notice is gone and the app loads `/`

#### Scenario: The Notice clears

- **GIVEN** the Notice is shown
- **WHEN** the person opens another screen
- **THEN** the Notice is gone

#### Scenario: Escape

- **WHEN** the menu is open and the person presses Escape
- **THEN** the menu closes and the button has focus
