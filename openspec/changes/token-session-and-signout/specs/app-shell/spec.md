## MODIFIED Requirements

### Requirement: Sign-in and session

With no session the app SHALL show the sign-in screen of `sign-in-page` (`main`, the heading "Sign in", the field "Access token" with `type="password"` and `autocomplete="off"`, the button "Sign in"). Submitting SHALL cut the spaces at both ends and send `POST /auth/token-login` with `{ "token": <value> }` (`token-session`). On `204` the app SHALL read `GET /api/v1/session` with the cookie and go to the first screen (`#/sources` when the source list is empty, otherwise `#/build`). On `401` the field SHALL be in `error` with the `role="alert"` text "That token was not accepted."; on a network failure the error `Notice` "The server could not be reached. Try again in a moment." shows and the field keeps its value. Any `401` from a later call SHALL show the sign-in screen with the info `Notice` "Your session ended. Sign in again." The token SHALL be kept nowhere (`token-session`, "The browser keeps no token"). Sign out is `POST /auth/logout` (`app-navigation`).

#### Scenario: Good token

- **GIVEN** `API` answers `POST /auth/token-login` `204`, `GET /api/v1/session` `200` and `GET /api/v1/sources` `{ "sources": [] }`
- **WHEN** the user types `T` into "Access token" and presses "Sign in"
- **THEN** the login body held `T`, no later call carried `Authorization`, `STORE` is empty, and the heading "Sources" is shown with the first-run text of `source-screens`

#### Scenario: Bad token

- **GIVEN** `API` answers `POST /auth/token-login` `401`
- **WHEN** the user signs in with `x`
- **THEN** the alert "That token was not accepted." is shown, the field is in `error`, `STORE` is empty

#### Scenario: Server unreachable

- **GIVEN** the call to `POST /auth/token-login` fails with no answer
- **WHEN** the user signs in with `T`
- **THEN** the Notice "The server could not be reached. Try again in a moment." is shown, the field is not in `error` and still holds `T`, `STORE` is empty

#### Scenario: Session ends

- **GIVEN** a signed-in app and `API` answering `401` to `GET /api/v1/sources`
- **WHEN** the sources screen loads
- **THEN** the sign-in screen shows "Your session ended. Sign in again."

#### Scenario: Token stays out of sight

- **WHEN** the user has signed in with `T`
- **THEN** `document.body.innerHTML`, `location.href`, `localStorage` and `sessionStorage` do not contain `T`

#### Scenario: Sign out

- **WHEN** the user presses "Sign out" and `POST /auth/logout` answers `302`
- **THEN** the app loads `/` and the sign-in screen is shown (also for `401` and `403`); when it answers `500` the app stays signed in and shows "Sign-out did not complete. Try again."
