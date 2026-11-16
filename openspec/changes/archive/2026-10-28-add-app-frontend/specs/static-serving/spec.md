## ADDED Requirements

Scenarios start the built service (`dist/cli.js serve`) with the environment of the group 6a scenarios plus `STATIC_DIR` naming a folder `S` made by the test: `S/index.html` (`<!doctype html><title>x</title><div id="root"></div>`), `S/assets/app-abc.js` (`console.log(1)`), `S/assets/app-abc.css` (`body{}`), `S/favicon.svg` (an SVG), and a file `OUTSIDE.txt` next to `S`.

### Requirement: Serving the app

When `STATIC_DIR` names a directory (or, unset, when `<install>/public` exists, where `<install>` is the folder that holds `dist`), the service SHALL answer `GET` and `HEAD` for: `/` and `/index.html` with the file `index.html`; any path under `/assets/` with the file of that name; `/favicon.svg`; nothing else. `index.html` SHALL carry `content-type: text/html; charset=utf-8` and `cache-control: no-cache`; files under `/assets/` SHALL carry `cache-control: public, max-age=31536000, immutable` and the content type of their extension (`.js` `text/javascript; charset=utf-8`, `.css` `text/css; charset=utf-8`, `.svg` `image/svg+xml`, `.json` `application/json`, `.map` `application/json`, `.woff2` `font/woff2`, `.png` `image/png`, `.ico` `image/x-icon`, any other `application/octet-stream`). Any other path outside `/api/` and the probes SHALL keep the answer of before this change (`404` `{"error":"not_found"}`). Methods other than `GET` and `HEAD` on the served paths SHALL answer `405` with `allow: GET, HEAD`. A missing file under `/assets/`, a directory, and any path that after decoding contains `..`, a backslash, a NUL, or a second slash segment escaping `/assets/` SHALL answer `404` `{"error":"not_found"}`; no file outside the directory is ever read (symbolic links that leave the directory are not followed). When no directory exists `/` answers `404` as before and the API is unaffected. Static answers need no credential. They are logged like any request (path without query, no credential).

#### Scenario: The app and its files

- **WHEN** `GET /`, `GET /index.html`, `GET /assets/app-abc.js`, `GET /assets/app-abc.css`, `GET /favicon.svg` are sent with no credential
- **THEN** each is `200` with the body of its file, the content type and cache header above

#### Scenario: HEAD

- **WHEN** `HEAD /` and `HEAD /assets/app-abc.js` are sent
- **THEN** both are `200` with the same headers as `GET` and no body

#### Scenario: Other paths and methods

- **WHEN** `GET /settings`, `GET /assets/nope.js`, `GET /assets/`, `POST /` are sent
- **THEN** they are `404` `{"error":"not_found"}`, `404`, `404`, `405` with `allow: GET, HEAD`

#### Scenario: No traversal

- **WHEN** `GET /assets/../OUTSIDE.txt`, `GET /assets/%2e%2e/OUTSIDE.txt`, `GET /assets/..%2fOUTSIDE.txt`, `GET /assets/%2e%2e%5cOUTSIDE.txt`, `GET /assets/a%00.js` are sent on a raw socket (so the client does not normalise them)
- **THEN** every answer is `404` and none contains the text of `OUTSIDE.txt`; and a symbolic link `S/assets/link.txt` to `OUTSIDE.txt` answers `404`

#### Scenario: No directory

- **GIVEN** a service started without `STATIC_DIR` and with no `public` folder next to `dist`
- **WHEN** `GET /` is sent
- **THEN** the answer is `404` `{"error":"not_found"}` and `GET /api/v1/session` with the token is `200`

#### Scenario: API and probes are untouched

- **WHEN** `GET /api/v1/nope`, `GET /livez`, `GET /readyz` are sent with `STATIC_DIR` set
- **THEN** they answer as before this change

### Requirement: Headers of the page

The answer for `/` and `/index.html` SHALL carry: `content-security-policy` exactly `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`; `x-content-type-options: nosniff`; `referrer-policy: no-referrer`; `x-frame-options: DENY`. Files under `/assets/` SHALL carry `x-content-type-options: nosniff`.

#### Scenario: Headers

- **WHEN** `GET /` is sent
- **THEN** the four headers have the values above, and `GET /assets/app-abc.js` has `x-content-type-options: nosniff`

### Requirement: Variable, image and documents

`STATIC_DIR` SHALL be an optional non-secret variable (a path), validated by `serve` (a value that is not an existing directory is a problem line naming `STATIC_DIR`), and listed in `docs/configuration.md` with its default. The Dockerfile SHALL build the frontend in the build stage and the runtime image SHALL hold the result in `/app/public` (so the default needs no variable); the image smoke test SHALL fetch `/` and expect `200` and `content-security-policy`. The production image keeps its rules (non-root, read-only filesystem, digest-pinned, at most 250 MB).

#### Scenario: Bad directory

- **WHEN** `serve` is started with `STATIC_DIR=/nonexistent`
- **THEN** it exits `1` with a problem line naming `STATIC_DIR`

#### Scenario: Image

- **WHEN** the image is built and run read-only as in group 1
- **THEN** `GET /` is `200` with the page and `/assets/<the built js file>` is `200`, and the image size is at most 250 MB

#### Scenario: Docs

- **WHEN** `docs/configuration.md` is read
- **THEN** it lists `STATIC_DIR` with its default
