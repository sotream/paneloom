## MODIFIED Requirements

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

### Requirement: The token stays out of sight

The token SHALL exist in the page only as the value of the input. It SHALL NOT be in the DOM as text or attribute, in a URL, in the notices, in a log or console output, in `localStorage` or `sessionStorage`, or in an error message. The notice codes of `?notice=` SHALL be a closed list (`session_ended`, `oidc_failed`); the page SHALL NOT reflect a provider's or a server's text.

#### Scenario: Token not in the DOM

- **WHEN** the person has typed `T`, shown it, submitted it and got an error or a success
- **THEN** `document.body.innerHTML` contains `T` in no text node or attribute (only the input's value property), `location.href`, `localStorage` and `sessionStorage` do not contain it, and the console has no line with it
