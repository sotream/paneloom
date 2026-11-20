# logout-post-corrections

## Why

The tester of `logout-post` (#494) found that a cross-site form `POST` to `/auth/logout` never reaches the CSRF rule: the service answers every form or `text/plain` body with `415` `{"error":"bad_request"}` before the handler runs. The spec says any other `POST` answers `403` `csrf`. The behaviour is safe (no sign-out, no `Set-Cookie`), so the spec is corrected to the code, and the case gets a scenario.

## What Changes

- `oidc-login` "Sign-out is POST only": a form or `text/plain` body answers `415` before the rule; a scenario for it. Nothing else in the requirement changes.

## Impact

Spec only. The tester's suite already checks the `415` (`tester-logout-post`, the form-shaped POST test). Archive after `logout-post`.
