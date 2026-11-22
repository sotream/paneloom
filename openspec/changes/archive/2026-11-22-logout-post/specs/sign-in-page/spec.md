## MODIFIED Requirements

### Requirement: The No access screen

A person who is signed in and has no role SHALL see the same canvas and card with:

- the heading "No access" (the one `h1`);
- the line "Your account is signed in, but it has no role in Paneloom. Ask an admin to give you access.";
- a button "Sign out" (secondary, `size="l"`, a native `button`, not a link) that signs out as the account menu does: `POST /auth/logout` with the session's CSRF value (see `oidc-login`, "Sign-out is POST only"; the value comes from the `no_access` answer, see `roles`), then the app loads `/`. It SHALL NOT be a link to `/auth/logout`, and the app SHALL NOT send a `GET` to `/auth/logout`;
- the footer "Signed in as <label>", where the label is the person's label from the session. When there is no label the footer SHALL NOT be shown.

#### Scenario: Texts

- **WHEN** a signed-in account has no role and the label "Maria Ivanova"
- **THEN** the screen shows "No access", the line above, a secondary "Sign out" button and "Signed in as Maria Ivanova"

#### Scenario: Sign out

- **WHEN** the person presses "Sign out"
- **THEN** the app sends one `POST /auth/logout` carrying `x-paneloom-csrf` and no `GET` to `/auth/logout`, the session cookie is cleared, and the app then shows the sign-in screen
