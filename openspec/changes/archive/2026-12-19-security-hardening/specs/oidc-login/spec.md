## ADDED Requirements

### Requirement: Cookie names under https

Under an `https` `PUBLIC_URL` the session cookie SHALL be named `__Host-paneloom_session` (`Secure`, `Path=/`, no `Domain`) and the login cookie `__Secure-paneloom_login` (`Path=/auth`); under `http` they keep `paneloom_session` and `paneloom_login`. The service SHALL read only the names of its mode: under https a cookie `paneloom_session` SHALL be ignored (`401`). Sign-out SHALL clear the cookie of its mode. This replaces the name in "Cookie flags" and in the sign-out `Set-Cookie`.

#### Scenario: https

- **WHEN** a sign-in completes under `PUBLIC_URL=https://paneloom.example.test`
- **THEN** `Set-Cookie` starts `__Host-paneloom_session=`, has `Secure`, `Path=/` and no `Domain`

#### Scenario: A planted old name

- **GIVEN** https mode and a valid session value
- **WHEN** a request carries it as `paneloom_session`
- **THEN** the answer is `401`

#### Scenario: http localhost

- **WHEN** a sign-in completes under `http://localhost:8080`
- **THEN** the cookie is `paneloom_session` without `Secure`, and works

#### Scenario: Upgrade

- **WHEN** a browser holding `paneloom_session` calls the service under https after the upgrade
- **THEN** it is `401`, a new sign-in sets `__Host-paneloom_session` and works
