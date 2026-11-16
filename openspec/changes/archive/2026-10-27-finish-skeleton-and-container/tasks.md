## 1. Verify and fix

- [ ] 1.1 Build the image and run every scenario of `container-image`, `service-lifecycle`, `internal-store`, `health-endpoints`, `cli`, `runtime-configuration`, `structured-logging` as written; fix every mismatch
- [ ] 1.2 Run the static scenarios of `monorepo-skeleton`, `deploy-examples` and `ci-pipeline` as written (render with `kubectl kustomize`, parse JSON and YAML, check exact versions, pinned digests, permissions, job names); fix every mismatch
- [ ] 1.3 Finding A: preferred `podAntiAffinity` on the Deployment; keep `.kube-linter.yaml` strict
- [ ] 1.4 Finding B: close only idle connections on `SIGTERM`; test for the parse-stage request and the idle connection

## 2. Close-out

- [ ] 2.1 `pnpm check` passes; test and file counts did not decrease
- [ ] 2.2 Report what was run and what could not be run
