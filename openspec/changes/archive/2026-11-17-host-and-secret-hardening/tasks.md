## 1. Service

- [x] 1.1 `config.ts`: `PUBLIC_URL` parsed in both modes (`publicOrigin`), `Config.publicUrl`; refuse placeholder and weak `AUTH_TOKEN` and `SECRET_KEY` with the generate hint
- [x] 1.2 `app.ts`: `hostAllowed` and the `421` in the first `onRequest` hook, probes exempt; `lifecycle.ts` passes the host of `PUBLIC_URL`
- [x] 1.3 Tests that fail on `main` first: `config.test.ts` (refusals, `PUBLIC_URL`), `app.test.ts` (Host check), `service.integration.test.ts` (real process: 421, loopback, `PUBLIC_URL`, refusal to start)
- [x] 1.4 Existing tests and fixtures use generated-looking secrets instead of repeated characters

## 2. Deployment examples

- [x] 2.1 `deploy/compose.yaml`: `${PANELOOM_AUTH_TOKEN:?}`, `${PANELOOM_SECRET_KEY:?}`, `PUBLIC_URL` from `PANELOOM_PUBLIC_URL`; `scripts/smoke-compose.sh` generates the values and checks the `421` and the probe exemption; CI `config -q` step sets throwaway values; `scripts/smoke-image.sh` uses a non-placeholder key
- [x] 2.2 `deploy/k8s/ingress.yaml` lists the app paths; ConfigMap `PUBLIC_URL`; Secret example placeholders; ECS `PUBLIC_URL` (and `check-ecs.sh` allows it among the environment names)
- [x] 2.3 `repo.test.ts`: Compose `:?`, Ingress paths and no rule matching a probe, ConfigMap host equals an Ingress host, Secret example refused by `loadConfig`

## 3. Docs and closing

- [x] 3.1 `docs/security.md`, `docs/threat-model.md`, `docs/install.md`, `docs/operations.md`, `docs/configuration.md`, `deploy/README.md`, `README.md`, `CHANGELOG.md` (upgrade note)
- [x] 3.2 `pnpm check`, `pnpm build`
