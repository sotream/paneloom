## MODIFIED Requirements

### Requirement: Sign-in and session

Without a token in `storage` under the key `paneloom.token` the app SHALL show the sign-in screen of `sign-in-page`: a `main` landmark with the one heading "Sign in", a field labelled "Access token" (`type="password"`, `autocomplete="off"`) and a button "Sign in". Submitting SHALL cut the spaces at the start and the end of the value and call `GET /api/v1/session` with `Authorization: Bearer <value>`. On `200` the token SHALL be stored in `sessionStorage` semantics (the injected `storage`) and the app SHALL go to the first screen (`#/sources` when the source list is empty, otherwise `#/build`). On `401` the field SHALL be in `error` and an element with `role="alert"` SHALL say "That token was not accepted." and nothing SHALL be stored. On a network failure an error `Notice` above the form says "The server could not be reached. Try again in a moment.", the field is not in `error` and keeps its value. Any `401` answer from any later call SHALL clear the token and show the sign-in screen with the info `Notice` "Your session ended. Sign in again." The token SHALL never appear in the DOM (except as the input's value), the URL, a log, or `localStorage`. "Sign out" in the navigation SHALL clear the token and show sign-in.

#### Scenario: Good token

- **GIVEN** `API` answers `GET /api/v1/session` `200` for `T` and `GET /api/v1/sources` `{ "sources": [] }`
- **WHEN** the user types `T` into "Access token" and presses "Sign in"
- **THEN** the call carried `Bearer T`, `STORE` holds `paneloom.token` `T`, and the heading "Sources" is shown with the first-run text of `source-screens`

#### Scenario: Bad token

- **GIVEN** `API` answers `401`
- **WHEN** the user signs in with `x`
- **THEN** the alert "That token was not accepted." is shown, the field is in `error`, `STORE` is empty

#### Scenario: Server unreachable

- **GIVEN** the call to `GET /api/v1/session` fails with no answer
- **WHEN** the user signs in with `T`
- **THEN** the Notice "The server could not be reached. Try again in a moment." is shown, the field is not in `error` and still holds `T`, `STORE` is empty

#### Scenario: Session ends

- **GIVEN** a signed-in app and `API` answering `401` to `GET /api/v1/sources`
- **WHEN** the sources screen loads
- **THEN** `STORE` is empty and the sign-in screen shows "Your session ended. Sign in again."

#### Scenario: Token stays out of sight

- **WHEN** the user has signed in with `T`
- **THEN** `document.body.innerHTML`, `location.href` and `localStorage` do not contain `T`

#### Scenario: Sign out

- **WHEN** the user presses "Sign out"
- **THEN** `STORE` is empty and the sign-in screen is shown
