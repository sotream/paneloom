## 1. Provider

- [x] 1.1 `openai-compatible` provider: request, response mapping, errors, spacing, no key in any message (tests with a local fake server and no real key)
- [x] 1.2 Configuration in `packages/model` and `packages/backend`, registry entry, secret rules as for the Ollama key

## 2. Deployment and docs

- [x] 2.1 `deploy/compose.yaml` pass-through of the new variables; the key only from `deploy/.env` or a secret file
- [x] 2.2 `docs/model.md`, `docs/configuration.md`, `docs/security.md`, `docs/support.md`, `CHANGELOG.md`

## 3. Closing

- [x] 3.1 `pnpm check` passes and CI is green
