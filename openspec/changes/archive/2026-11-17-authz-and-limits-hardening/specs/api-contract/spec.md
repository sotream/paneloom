## ADDED Requirements

### Requirement: Headers of JSON answers

Every answer of the service SHALL carry `x-content-type-options: nosniff`. Every answer whose `content-type` is `application/json` (the API, the probes, the error answers, the `404` and `405` answers) SHALL carry `content-security-policy: default-src 'none'; frame-ancestors 'none'`. The page `/` and `/index.html` keeps its own policy (see `static-serving`). When `PUBLIC_URL` is an `https://` address, every answer SHALL carry `strict-transport-security: max-age=31536000`; with no `PUBLIC_URL`, or an `http://` one, it SHALL NOT.

#### Scenario: JSON answers

- **WHEN** `GET /livez`, `GET /api/v1/openapi.json`, an unknown path and `POST /livez` are sent
- **THEN** each answer has `x-content-type-options: nosniff` and the CSP above

#### Scenario: HSTS

- **GIVEN** `PUBLIC_URL=https://paneloom.example.com`, and then `PUBLIC_URL=http://127.0.0.1:8080`
- **WHEN** any route is called
- **THEN** the first answers carry `strict-transport-security: max-age=31536000` and the second do not
