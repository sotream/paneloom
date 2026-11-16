## Context

The service is stateless, reads configuration from variables, talks to PostgreSQL and Ollama, and serves the app. Spec section 11 lists production and open-source requirements; this change covers those that are documentation, packaging and verification, and records the rest in a checklist rather than pretending.

## Goals / Non-Goals

**Goals:** a stranger can start the product from a fresh clone with one command and a model, understand what it does with their data, report a problem, and see which promises are tested.

**Non-Goals:** see `proposal.md`, "Out of scope".

## Decisions

1. **Threat model as a table, tested for honesty.** `docs/threat-model.md` has one row per threat with columns Threat, Control, Evidence. Evidence is a repository path of a test or a spec requirement; a test fails if a cited path does not exist. This keeps the document from drifting without an extra tool.
2. **Threats covered** (each has a control already in the code): model output as an attack (invalid or hostile dashboard description, prompt injection through data), a write through a data source, SQL injection through widget queries, credential exposure (stored sources, logs, DOM), cross-site scripting through widget text, SSRF through a source URL or the Ollama host, a hostile CSV (formulas, size, type), token guessing and timing, a rogue remote model, denial through large results, supply chain (pins, audit, digests).
3. **Compose gives a working product.** The `app` service gets `OLLAMA_HOST` (default `http://ollama:11434`) and the sandbox URLs; an `ollama` service sits behind the profile `ollama` (`docker compose --profile ollama up`), so a person with Ollama on the host can set `PANELOOM_OLLAMA_HOST` and skip it. The sandbox database and its two roles are created by an init script on a fresh volume (`deploy/postgres-init/`); the app never gets a superuser of the sandbox. Defaults stay dev-only and documented; nothing secret is new.
4. **Smoke test owns its project.** `scripts/smoke-compose.sh` uses the Compose project name `paneloom-smoke`, never touches other projects or volumes, and removes its own containers, network and volume on exit (`down -v` with that project name only). It checks readiness, `/`, `/api/v1/session` with the dev token, the sandbox (a CSV upload of a small file and a schema read of it), and does not call a model (no model is guaranteed in CI).
5. **Docs are checked, not just written.** One backend test reads the documents: relative links resolve, every env var of `ENV_VARS` and every route of the API table appears, the README links the guides, and the repository contains none of the designer's contact details and no credential shapes.
6. **Secrets scan without a vendor.** `scripts/scan-secrets.sh` runs `git grep` over the tree and `git log -p` over history for private key headers, cloud key shapes and URLs that carry a password other than the documented test values; it prints file and shape, never the match. CI runs it in the `audit` job.
7. **Honest status.** The README says what exists and what does not (no licence yet, no published image, single-user token). The designer credit stays a placeholder until the owner has her approved text.
8. **Community files without private data.** Security reports go through GitHub private vulnerability reporting (no email address in the repository). The code of conduct is short and written for this project.

## Risks / Trade-offs

- A Compose job adds minutes to CI and pulls images; it runs only on pull requests that touch `deploy/`, `Dockerfile`, `scripts/` or `packages/backend`, and on `main`.
- The history scan can only match shapes it knows; the checklist says it is a floor, not a guarantee.
- Documentation tests are string checks; they catch drift, not wrong prose.

## Open questions

Each has a default; it changes on the owner's word.

1. Authentication and limits (OIDC, roles, rate limits, budgets, metrics): next change or later? Answer: separate OpenSpec changes after this one; the single-user token stays the documented default.
2. Ollama in Compose by profile or on the host only. Answer: profile (decision 3).
3. Where security reports go. Answer: GitHub private vulnerability reporting (decision 8); an email address only if the owner supplies one.
4. Licence, credit text, visibility. Answer: unchanged and open; the checklist lists them.
