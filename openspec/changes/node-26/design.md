## Decision

On 20 Nov 2026 the owner decided to move the runtime and the toolchain from Node 24 to Node 26, the current LTS. This replaces "the runtime stays on Node 24" in `docs/spec.md` section 9.

## Versions and digests (researched 20 Nov 2026, read-only)

| Item | Value | Source |
|---|---|---|
| Node 26 LTS | `v26.13.1` (codename Lithium, 2026-11-10); `v26.13.0` was the first LTS | https://nodejs.org/dist/index.json |
| Tarball linux-x64 | `node-v26.13.1-linux-x64.tar.xz` sha256 `5c063e46bab0fbc1c17cc445d7ff129cbdcd0471be6ed83b6ab864f8143bc864` | https://nodejs.org/dist/v26.13.1/SHASUMS256.txt |
| Tarball linux-arm64 (not used) | sha256 `89e1853138db51e8b82d3e98ba9c0d3f2956a28e5e55ea1b7e12d25aae92d5dd` | same |
| `node:26-trixie-slim` | `sha256:e6bedef217677b276c591795e169840edd9096dbf13f29df8ef8d1856b8820bc` | Docker Hub registry API, `docker-content-digest` of the index |
| `node:26-trixie` | `sha256:e18c3ccdf7d71619990b0e85639f506e2028a95410999cab24cc373cbd10e0ac` | same |
| `node:26-bookworm-slim` (not used) | `sha256:5df79989ed685e09f0a98019db4cebfb22fb9df1a53c0161664a011f7ff6b0f1` | same; it exists |
| `node:26-bookworm` (not used) | `sha256:b7087bc4d973034b30854b378ba107f9fab622b47514cb7e2592e41b8bab8d49` | same; it exists |
| `gcr.io/distroless/nodejs26-debian13:nonroot` | `sha256:1d736cf8b5716c07a245301f92717143215d248fd55771ee1936ef4b3302e531` | `https://gcr.io/v2/distroless/nodejs26-debian13/manifests/nonroot` |
| `gcr.io/distroless/nodejs26-debian12` | does not exist (HTTP 404) | same endpoint |
| `@types/node` 26 | latest `26.6.6` | `npm view @types/node@26 version` |
| pnpm | `packageManager` stays `pnpm@12.15.0` (registry has 12.21.0; not part of this change) | `npm view pnpm version` |

Digests are of the multi-arch image index. The implementer must re-fetch them just before editing (a tag can move) and use the values then current; the values above are the expected ones.

Local check: `~/.nvm/versions/node/v26.13.1` is the latest 26 LTS (`node -v` prints v26.13.1; v26.13.0 is also installed). It bundles undici 8.12.4 (Node 24.22.1 bundles 7.30.1).

## Debian base

Distroless ships Node 26 for Debian 13 (trixie) only. So the runtime is `nodejs26-debian13`, and the build stage is `node:26-trixie-slim` so that the glibc of the build and of the runtime are the same (Debian 13, glibc 2.41). The CI `container:` images move to `node:26-trixie` for the same reason (tests and build run on what the image runs on). The alternative, staying on bookworm for build and CI, would work today (no native modules) but leaves a glibc mismatch that bites the day a native dependency appears. The `release-images` multi-arch build is unchanged: both trixie images and the distroless image are multi-arch indexes.

## Side benefit

Node 26 bundles undici 8.x. undici 8 guards the `setTypeOfService` call that throws EINVAL on some sockets (nodejs/undici#5547, #6075); on Node 24.22.1 (undici 7.30.1) it hits our integration runs (see the `undici EINVAL watch` and #512, which replaces `fetch` by `node:http` in the readiness probe). With Node 26 that workaround is no longer needed and the probe goes back to `fetch`.

## Risks

- Native dependencies: none found. `pnpm-workspace.yaml` has `esbuild: false` for build scripts; the lockfile has no sharp, better-sqlite3, bcrypt, argon2, canvas or node-gyp package. Node 26 has ABI 147 (Node 24: 137), which matters only for a future native module.
- Node 26 removals and runtime deprecations (from the v26.0.0 release notes and https://nodejs.org/api/deprecations.html), grepped over `packages/*/src` and `scripts`, no hit in our code:
  - `http.Server.prototype.writeHeader()` removed (use `writeHead`): not used.
  - `_stream_wrap`, `_stream_readable`, `_stream_writable`, `_stream_duplex`, `_stream_transform`, `_stream_passthrough` removed: not used.
  - DEP0182 (GCM auth tag shorter than 16 bytes without `authTagLength`) end of life: no `createCipheriv`, `createDecipheriv` or `setAuthTag` in `packages/*/src`.
  - DEP0203 and DEP0204 (`CryptoKey` passed to `node:crypto`, `KeyObject.from()` with non-extractable key), DEP0201 (`Duplex.toWeb({ type })`), `module.register()`: runtime deprecation only; no use of `CryptoKey`, `KeyObject`, `toWeb` or `register` in `packages/*/src`.
  - The implementer repeats the grep in tasks 1 as a check and runs the full suite with `--throw-deprecation` once (task 5) to catch a deprecation reached only through a dependency.
- undici 8 changes `fetch` behaviour in edges (for example HTTP upgrades with bodies). Our code uses `fetch` for the model (Ollama and cloud providers), webhooks and tests; the integration run (task 5) covers them. A failure there is a finding to report, not to patch in this change.
- Debian 13 base: new libssl3 and glibc. The Node binary in distroless bundles its own OpenSSL, as before. `.trivyignore` has three entries tied to `libssl3 3.0.18-1~deb12u2` of the old base; they may no longer match. The implementer runs the trivy gate (task 6) and removes only the entries it no longer needs, keeping any it still needs with a comment naming `debian13`.
- Image size: the limit is 250 MB uncompressed (spec section 12 decisions). The distroless Debian 13 base is not larger by more than a few MB in the past; `scripts/check-image.sh` verifies. If it exceeds the limit, stop and report; do not raise the limit.
- Tooling versions (TypeScript, eslint, vitest, vite) are exact in the lockfile and are not changed here; if one fails on Node 26, stop and report the failing command and message.

## Alternatives not taken

- Stay on bookworm for build and CI and only change the runtime to trixie: rejected above (glibc mismatch).
- Move only the toolchain, not the image: rejected; the owner decided runtime and toolchain.
