## 1. Labels

- [x] 1.1 `Dockerfile`: `licenses` is `Apache-2.0`, `base.name` is the runtime base without its digest.
- [x] 1.2 `scripts/check-image.sh` expects `Apache-2.0`.
- [x] 1.3 Tests: the label check, and `base.name` against the runtime `FROM` line.
