## MODIFIED Requirements

### Requirement: Variable, image and documents

`STATIC_DIR` SHALL be an optional non-secret variable (a path), validated by `serve` (a value that is not an existing directory is a problem line naming `STATIC_DIR`), and listed in `docs/configuration.md` with its default. The Dockerfile SHALL build the frontend in the build stage and the runtime image SHALL hold the result in `/app/public` (so the default needs no variable); the image smoke test SHALL fetch `/` and expect `200` and `content-security-policy`. The production image keeps its rules (non-root, read-only filesystem, digest-pinned, at most 350 MB).

#### Scenario: Bad directory

- **WHEN** `serve` is started with `STATIC_DIR=/nonexistent`
- **THEN** it exits `1` with a problem line naming `STATIC_DIR`

#### Scenario: Image

- **WHEN** the image is built and run read-only as in group 1
- **THEN** `GET /` is `200` with the page and `/assets/<the built js file>` is `200`, and the image size is at most 350 MB

#### Scenario: Docs

- **WHEN** `docs/configuration.md` is read
- **THEN** it lists `STATIC_DIR` with its default
