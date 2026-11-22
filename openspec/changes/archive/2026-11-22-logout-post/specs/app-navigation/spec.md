## MODIFIED Requirements

### Requirement: Account menu

The account menu SHALL be a menu button 28 px high (`size-control-s`). It SHALL have `space-1` padding at its sides and `space-1` between its parts, and it SHALL show:

- the person's initial in a 24 px circle on `surface-sunken`: the first letter of the name, upper case, in `control` and `text-muted`;
- a 16 px chevron-down.

The button's accessible name SHALL be "Account menu", with a tooltip that gives the name. The menu SHALL show the name, the role, in token mode the line "Signed in with an access token", then Settings and Sign out as menu items (no framed button). With a cookie session, Sign out SHALL send `POST /auth/logout` with the session's CSRF value in `x-paneloom-csrf` and then load `/`; it SHALL NOT navigate to or link to `/auth/logout`. In token mode it SHALL remove the stored token and make no request. It SHALL NOT use "static token" as a name. It SHALL open with Enter, Space or ArrowDown, move with the arrow keys, Home and End, close with Escape and return focus to its button.

#### Scenario: The initial

- **WHEN** the signed-in label is "Ariel"
- **THEN** the button shows "A", is named "Account menu" and its tooltip says "Ariel"

#### Scenario: The size

- **WHEN** the bar is measured in light and dark at 1440 and 320 px
- **THEN** the account button is 28 px high and its circle is 24 px

#### Scenario: Sign out

- **WHEN** the person chooses Sign out
- **THEN** they are signed out: with a cookie session the app sends one `POST /auth/logout` carrying `x-paneloom-csrf` (see `oidc-login`, "Sign-out is POST only"), sends no `GET` to `/auth/logout`, then loads `/` and shows the sign-in screen; in token mode the stored token is removed, the sign-in screen shows, and no request goes to `/auth/logout`

#### Scenario: Escape

- **WHEN** the menu is open and the person presses Escape
- **THEN** the menu closes and the button has focus
