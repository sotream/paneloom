Implementation starts only after the owner approves this change and the lead says so. Each group is one commit, with no AI attribution and no real credential. Every shell command starts with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"` (after group 1 the default toolchain is Node 26). Never read `.env` files. Stop services you start and check `ps` for orphan `cli.js serve` processes before reporting. Do not edit merged OpenSpec changes or `docs/spec.md`.

## 1. Re-check values and the code

- [ ] 1.1 Re-fetch the values in `design.md` ("Versions and digests") and use the current ones if a tag moved: `curl -s https://nodejs.org/dist/v26.13.1/SHASUMS256.txt | grep linux-x64.tar.xz`; the registry digests of `node:26-trixie-slim` and `node:26-trixie` (Docker Hub token, `HEAD https://registry-1.docker.io/v2/library/node/manifests/<tag>` with the OCI index Accept header, `docker-content-digest`); `https://gcr.io/v2/distroless/nodejs26-debian13/manifests/nonroot`. Check `nodejs.org/dist/index.json` still shows v26.13.1 as the latest 26 LTS; if a newer 26 LTS exists, use it everywhere below and say so in the PR.
- [ ] 1.2 Re-run `git grep -n -I -E "24" -- Dockerfile .github .nvmrc package.json docs CONTRIBUTING.md README.md scripts .trivyignore packages/*/package.json packages/backend/test` and `git grep -n -E "nodejs24|node:24|Node 24|Node\.js 24|node 24|>=24"` and confirm the lines in groups 2 to 5 are all of them (`ubuntu-24.04`, dates and counts such as "24 hours" are not Node and stay).
- [ ] 1.3 Re-run the removed-API grep: `git grep -n -E "writeHeader\(|_stream_|createCipheriv|createDecipheriv|setAuthTag|CryptoKey|KeyObject|toWeb\(|module\.register" -- 'packages/*/src' scripts`. Expect no hit. Any hit: stop and report.

## 2. Toolchain files

- [ ] 2.1 `.nvmrc`: the single line `24` becomes `26`.
- [ ] 2.2 `package.json` line 6: `"engines": { "node": ">=24" }` becomes `"engines": { "node": ">=26" }`.
- [ ] 2.3 `@types/node`: in `package.json` (line 19) and in `packages/{backend,data,catalog,design-system,evals,model,storybook,frontend}/package.json`, change `"@types/node": "24.19.2"` to `"@types/node": "26.6.6"` (re-check the latest 26 with `npm view @types/node@26 version | tail -1`). Keep exact versions, no caret. `packageManager` stays `pnpm@12.15.0`.
- [ ] 2.4 Run `pnpm install` (not frozen) to update `pnpm-lock.yaml`; then `pnpm install --frozen-lockfile` must exit 0. The lockfile diff must only change `@types/node` entries (and what they pull, if anything). Any other changed package: stop and report.
- [ ] 2.5 `README.md` line 10: `[![Node.js 24](https://img.shields.io/badge/node-24-4a4943?...` becomes `[![Node.js 26](https://img.shields.io/badge/node-26-4a4943?...` (rest of the line unchanged).
- [ ] 2.6 `CONTRIBUTING.md` line 7: "You need Node.js 24 and pnpm 12." becomes "You need Node.js 26 and pnpm 12."
- [ ] 2.7 `docs/support.md` line 13: "- Node.js 24 (`.nvmrc`, the build image and the runtime image)." becomes "- Node.js 26 (`.nvmrc`, the build image and the runtime image)."
- [ ] 2.8 `docs/operations.md` line 64: "(Docker, Node 24, `jq` and `curl` needed)" becomes "(Docker, Node 26, `jq` and `curl` needed)".
- [ ] 2.9 `scripts/restore-test.sh` line 12: "Needs: docker, node 24, jq, curl" becomes "Needs: docker, node 26, jq, curl".
- [ ] 2.10 `packages/backend/test/repo.test.ts` line 37: `toBe(">=24")` becomes `toBe(">=26")`. Lines 212 and 213: `toContain("distroless/nodejs24")` becomes `toContain("distroless/nodejs26")` and `toMatch(/^node:24-/)` becomes `toMatch(/^node:26-/)`.
- [ ] 2.11 `packages/backend/test/scripts.test.ts` line 117: `"gcr.io/distroless/nodejs24-debian12:nonroot"` becomes `"gcr.io/distroless/nodejs26-debian13:nonroot"`.

## 3. Dockerfile

- [ ] 3.1 `Dockerfile` line 2: `FROM node:24-bookworm-slim@sha256:01d566e8d94d8c619591d78652babfccd3c6992a3dffa9ed5ab39e11cf6c70e9 AS deps` becomes `FROM node:26-trixie-slim@sha256:e6bedef217677b276c591795e169840edd9096dbf13f29df8ef8d1856b8820bc AS deps`.
- [ ] 3.2 `Dockerfile` line 31: `FROM gcr.io/distroless/nodejs24-debian12:nonroot@sha256:14d42e2511532589a7c7e01a753667a74fcc96266e137e8125006b87b0c32d0a AS runtime` becomes `FROM gcr.io/distroless/nodejs26-debian13:nonroot@sha256:1d736cf8b5716c07a245301f92717143215d248fd55771ee1936ef4b3302e531 AS runtime`.
- [ ] 3.3 `Dockerfile` line 42: the label `org.opencontainers.image.base.name="gcr.io/distroless/nodejs24-debian12:nonroot@sha256:14d42e..."` becomes `org.opencontainers.image.base.name="gcr.io/distroless/nodejs26-debian13:nonroot@sha256:1d736cf8b5716c07a245301f92717143215d248fd55771ee1936ef4b3302e531"` (the full digest, same as line 31).
- [ ] 3.4 Nothing else in the `Dockerfile` changes (the `/nodejs/bin/node` paths are the same in `nodejs26-debian13`; verify in group 6).

## 4. CI

- [ ] 4.1 `.github/workflows/ci.yaml` line 22: `NODE_IMAGE: node:24-bookworm@sha256:6449e19d8184d84062525b6a7524def03146c2cb04a7f08b076680d0e8e4240a` becomes `NODE_IMAGE: node:26-trixie@sha256:e18c3ccdf7d71619990b0e85639f506e2028a95410999cab24cc373cbd10e0ac`.
- [ ] 4.2 Lines 90, 115, 278 and 348: `container: node:24-bookworm@sha256:6449e19d...` becomes `container: node:26-trixie@sha256:e18c3ccdf7d71619990b0e85639f506e2028a95410999cab24cc373cbd10e0ac` (the full digest).
- [ ] 4.3 The five steps at lines 180, 213, 260 and 497 (four "Node 24" steps with their `run` blocks; recount with `grep -n "Node 24"`, replace every one): rename `- name: Node 24` to `- name: Node 26` and replace, inside the `run` block, `v24.21.0` by `v26.13.1` in all four lines, and the checksum by `5c063e46bab0fbc1c17cc445d7ff129cbdcd0471be6ed83b6ab864f8143bc864`:
  - `curl -fsSLO https://nodejs.org/dist/v26.13.1/node-v26.13.1-linux-x64.tar.xz`
  - `echo "5c063e46bab0fbc1c17cc445d7ff129cbdcd0471be6ed83b6ab864f8143bc864  node-v26.13.1-linux-x64.tar.xz" | sha256sum --check`
  - `tar -xJf node-v26.13.1-linux-x64.tar.xz -C "$RUNNER_TEMP"`
  - `echo "$RUNNER_TEMP/node-v26.13.1-linux-x64/bin" >> "$GITHUB_PATH"`
- [ ] 4.4 `git grep -n -E "24\.21\.0|fd8e59d5|6449e19d|node:24" -- .github` prints nothing. Other workflows (`release.yaml`) have no Node pin; confirm with `git grep -n -i node -- .github/workflows/release.yaml`.
- [ ] 4.5 If a job installs packages with `apt-get` inside the `node:26-trixie` container and a package name changed between bookworm and trixie, fix the name; the CI run in group 7 shows it.

## 5. Run under Node 26 (no push before this is green)

- [ ] 5.1 `nvm use 26` (or the PATH prefix above); `node -v` prints `v26.13.1`; `node -p process.versions.undici` prints `8.`-something.
- [ ] 5.2 `pnpm install --frozen-lockfile && pnpm check` exits 0 (lint, typecheck, unit tests, build as `pnpm check` defines them).
- [ ] 5.3 The full integration run: the repository's integration script (`pnpm test:integration`, which runs `scripts/integration.mjs` and starts its own PostgreSQL containers). It exits 0. Run it a second time with `NODE_OPTIONS=--throw-deprecation` and report any deprecation it throws (do not fix; report the dependency and the message). Count `setTypeOfService` / EINVAL occurrences in the output; the expected count is 0.
- [ ] 5.4 Stop every service you started; `ps aux | grep "cli.js serve"` shows no process of this worktree.

## 6. Image

- [ ] 6.1 `docker build -t paneloom:node26 .` exits 0 (also `--target deps` and `--target build`).
- [ ] 6.2 `bash scripts/check-image.sh paneloom:node26` (size limit 250 MB, configuration) exits 0. Over the limit: stop and report.
- [ ] 6.3 `bash scripts/smoke-image.sh paneloom:node26` exits 0 (read-only filesystem, `--cap-drop=ALL`, user 65532).
- [ ] 6.4 `bash scripts/check-sbom.sh` and the trivy gate as `docs/ci-gates.md` describes them (or the commands in the `image` job of `.github/workflows/ci.yaml`). Then `.trivyignore`: for each of its three CVE entries, run the gate without it; if the gate passes, delete the entry and its comment; if it still fails, keep the entry and change its comment so it names `gcr.io/distroless/nodejs26-debian13:nonroot` and the package version from the Debian 13 base. If the gate cannot run locally, leave `.trivyignore` unchanged and say so in the PR.
- [ ] 6.5 `docker run --rm --entrypoint /nodejs/bin/node paneloom:node26 -v` prints `v26.13.1` or newer 26 (this is what proves `/nodejs/bin/node` exists in the new base).
- [ ] 6.6 Remove only images and containers you created (`paneloom:node26`, `paneloom-smoke-*`). Never run `docker volume prune`.
- [ ] 6.7 If a script that starts `scripts/smoke-compose.sh` or `scripts/test-smoke-image.sh` / `scripts/test-restore-test.sh` exists and runs offline in under 10 minutes, run them too; report the result.

## 7. If #512 is merged: back to fetch

- [ ] 7.1 Check `gh pr view 512 --json state`. If it is not merged, skip this group and say so (if it is open, it can be closed as unnecessary after this change merges; that is the owner's call).
- [ ] 7.2 If merged: in `packages/backend/test/helpers.ts` delete the `probeReady` helper and its `// ponytail:` comment, and the `import http from "node:http";` line if nothing else uses it. In `packages/backend/test/api-harness.ts` restore the probe to `async () => (await fetch(\`http://127.0.0.1:${port}/readyz\`, { signal: AbortSignal.timeout(2000) })).status === 200` and remove `probeReady` from the import. Do the same for every other caller of `probeReady` (`git grep -n probeReady`). Run `pnpm --filter @paneloom/backend test:integration` twice; exit 0 and no EINVAL.

## 8. Pull request and after

- [ ] 8.1 One commit per group is fine; the pull request title is `feat: node-26 (runtime and toolchain on Node 26 LTS)`. The description lists the versions and digests used, the `.trivyignore` outcome and the deprecation report of 5.3. No AI attribution.
- [ ] 8.2 After the PR merges, the orchestrator edits `docs/spec.md` (open-items line, about line 147, "the runtime stays on Node 24" removed and the decision recorded) in the same or a following change, and archives `node-26`.
- [ ] 8.3 Worktree cleanup: remove the worktree and the branch once merged.
