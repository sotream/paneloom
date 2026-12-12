Spec first. The owner's approval of the prompt lines, the egress rule and the budget comes before any code (design, open questions 1 to 5). Each group is one commit on its own branch, one pull request, squash merged, in this order. This change is independent of `value-synonyms-ai`.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run in groups 1 to 4. Offline tests use the scripted provider and a throwaway local PostgreSQL bound to 127.0.0.1. The billed run is group 5, and the orchestrator starts it after the owner's OK.
- Never cut existing prompt wording for room: the size bound moves.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- `pnpm -r typecheck` before every merge (vitest does not typecheck).

## 1. Catalog and model

- [ ] 1.1 `packages/catalog`: the optional widget key `spellings` and its validation (`widget-assumptions`, “Spelling entries name the column of an assumption”); the exported JSON schema; tests of the five scenarios.
- [ ] 1.2 `packages/model`: `SchemaColumnInput.merged` and `mergedMore`, the data block, the validators of `prompt-builder`, “The data block carries merged names”; the two lines of `model-prompt` in all eight system tables; the version tables, `PromptId`, the 56 hashes, the moved size and room bounds; `docs/model.md`.
- [ ] 1.3 The parser and the repair messages accept and name `spellings` issues.

## 2. Backend

- [ ] 2.1 `generate`, `edit` and `chat` put the active rules on the schema of the prompt: names for a column with `values`, `true` for any other, nothing for hidden or inactive columns; no spelling in any message (a test builds the prompts and searches them).
- [ ] 2.2 Unit and integration tests of the scenarios of `model-prompt` and `prompt-builder` with a scripted provider; a no-rule schema builds the same text as before.

## 3. Frontend

- [ ] 3.1 Choices (`widget-inspector`): hide an assumption with a `spellings` entry whose column has an active rule; list it again after Remove or Undo; stories and the a11y checks.

## 4. Evals (offline)

- [ ] 4.1 `packages/evals`: `valueRules` on a case, the three checks, the eight cases and their scripted files, the helpdesk and shop seed additions; the offline run passes all, and the cases without rules are byte-identical in their prompts to the run before.
- [ ] 4.2 Docs: `docs/catalog.md` (`spellings`), `CHANGELOG.md`.

## 5. Full eval run (billed; needs the owner's OK of the budget first)

- [ ] 5.1 Orchestrator, after groups 1 to 4 are merged and the owner has said yes to the budget: one full run, Haiku 5.5 and Sonnet 5.5, all tiers (simple and shop, the new tier, AdventureWorks), `--repeat 5`, `--execute`, `GENERATE_ATTEMPTS=1`, `--debug-raw`. Estimate: about 5.7 USD (Haiku about 0.4, Sonnet about 5.3) plus about 0.4 USD for the baseline of the 8 new cases on the old prompt: about 6 USD, ceiling 8 USD with one targeted rerun. Never started by an implementer, never automatic.
- [ ] 5.2 `paneloom-eval compare --min-repeat 5 --require-gain --current` against the record of `widget-rows-name-once` (and the baseline of the new cases); no case below its baseline; the overall rate not lower.
- [ ] 5.3 A root cause for every failed run (owner rule): fix the case, the code or the prompt text. A prompt text change after the first run needs a new full run and a new budget OK. Commit the record under `docs/eval-runs/value-rules-in-prompt/`.

## 6. Checks and tester

- [ ] 6.1 `pnpm -r typecheck`, `pnpm lint`, unit and integration tests, `pnpm storybook` build.
- [ ] 6.2 Tester (black-box, from `specs/` only, without reading the diff): a test for each scenario of the ADDED and MODIFIED requirements, including the prompt scenarios (full prompt texts compared, nothing about a city or a hidden column in them) and Choices hiding; free runs only; the browser suites with `A11Y_BROWSER` on throwaway servers.

## 7. After merge

- [ ] 7.1 Remove the worktree and the branch once the pull requests are merged.
