## 1. Spec

- [x] 1.1 This change, approved by the owner (the record of the tester's finding; the behaviour is unchanged)

## 2. Tester

- [x] 2.1 `tester-logout-post`: a form, multipart or `text/plain` `POST` gets `415`, no `Set-Cookie`, and the session still answers `200` (in #494)
