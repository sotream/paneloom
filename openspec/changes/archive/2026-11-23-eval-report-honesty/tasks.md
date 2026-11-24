Implementation starts only after the owner approves this change and its decisions (`proposal.md`, "Decisions for the owner").

The work comes in this order, each part one commit on its own branch, squash merged:
1. the implementer's pull request (sections 1 to 5);
2. the tester's (section 6);
3. the closing (section 7).

Rules for every part:
- No AI attribution in a commit or a pull request.
- No real credential; test values only.
- No billed model run. Verification is scripted. The lead may do one free Groq smoke run (task 5.3); nobody else calls a hosted model.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- No change to `packages/model`, the cases, the scripted answers or the prompts.

## 1. Provider failures are errors (implementer)

- [x] 1.1 In `packages/evals/src/runner.ts`, after the generation (or chat turn), when `status` is `failed` and `modelErrorCodes` (import it from `@paneloom/model`) holds `gen.error.code`:
  - the run is `outcome` `"error"`, `result` `"failed"` and `checks` `[]`, with `error` `{ code, message }` from the result;
  - skip the checks.

  Every other failed code goes through the checks as today. Classify by the final result only (`eval-harness` "A provider failure is an error").
- [x] 1.2 Count an errored run (this one and the `run_failed` catch) in a per-case `errorCodes`, not in `issueCodes`. Set `erroredRuns` and `errorCodes` on the case only when above 0 (`eval-measurement` "Errored runs are counted apart").
- [x] 1.3 The case entry: the first failed run, else the first errored run, else the last passed run (`eval-measurement` "The run that stands for a case").
- [x] 1.4 In `report.ts`:
  - `CaseResult` gains `erroredRuns?`, `errorCodes?` and `anyOf?`;
  - `summary` gains `erroredRuns?`, set by `summarize` only when above 0;
  - `passRate` stays `passedRuns / runs`.

## 2. The report and the command line (implementer)

- [x] 2.1 `toMarkdown` and the stdout line in `run-cli.ts`: when `summary.erroredRuns` is above 0, end the `Pass rate:` line in `, <n> errored)`. Use one shared helper so both lines stay the same.
- [x] 2.2 `## Failures`: write an error case as ``- `<id>`: error <code>: <message>``. After the issue code table, add `## Error codes in errored runs` (`| Code | Count |`, sorted by count, then code), only when some case has `errorCodes`.
- [x] 2.3 The exit code rule is unchanged.

## 3. any_of paths (implementer)

- [x] 3.1 In `checks.ts`, `CheckResult` gains `alternative?: number` and `alternatives?: { type: string; detail?: string }[]`.
  - The `any_of` branch sets `alternative` (1-based) on `passed` and `skipped`.
  - On failure it sets `alternatives`: each alternative's first failed check, with its own `detail` as that check gave it.
  - Keep `detail` as it is today.
- [x] 3.2 `toMarkdown`: a failed check that has `alternatives` reads ``- `<id>`: any_of failed: [1] <type>: <detail>; [2] <type>: <detail>``, each detail cut to 60 characters. Other failure lines are unchanged.
- [x] 3.3 In the runner, build `anyOf` per case for the case's own top-level `any_of` checks (`eval-harness` "Paths over the runs"):
  - `check` is the 1-based position;
  - `held` is one count per alternative;
  - `none` counts the failed runs;
  - errored runs count in neither;
  - leave `anyOf` out when no run was judged.

## 4. --debug-raw (implementer)

- [x] 4.1 Call `onRaw` for every run, not only for failed or repaired runs. Write one record per entry of the run's `calls`, in order (`eval-harness` "--debug-raw writes every call of every run").
  - Take `promptId`, `attemptOutcome`, `errorCode` and `issueCount` from the trace by position: the selection first when it ran, then the attempts.
  - When there is no trace entry, set them `null`. Keep the `run_failed` rule of "The raw answers of a run with table selection" for the medium and heavy tiers.
- [x] 4.2 `RawRecord.runOutcome` becomes `"passed" | "failed" | "error"`. Update its doc comment and the one on `RunOptions.onRaw`.
- [x] 4.3 A run with no call writes nothing. Without `onRaw` nothing is wrapped differently, and the report is byte-identical with and without it.

## 5. Tests, docs and checks (implementer)

- [x] 5.1 Bring the existing non-tester tests that pin the old behaviour to the new one, and list each one in the pull request body:
  - `run-evals.test.ts` "provider failures are results";
  - `cli.test.ts` "A real provider that is down";
  - `debug-raw.test.ts` "a run that passed at once gives none" (now one record), and the `run_failed` record's `runOutcome`;
  - any `toEqual` on an `any_of` check result.

  Add the smallest tests for 1.1, 1.3, 2.1, 3.1 and 4.1. The `tester-*` files are the tester's. If one fails only on a literal named in the spec, change that literal and name it in the body.
- [x] 5.2 Update the docs:
  - `docs/model.md`: the `--debug-raw` paragraph (every run, every call, `runOutcome` `error`), and a short note on `error` runs, `erroredRuns`, `errorCodes`, `anyOf` and the `Pass rate:` suffix;
  - `CHANGELOG.md` (Changed): provider failures are `error` runs, not misses; `--debug-raw` writes every run; `any_of` results name their path.
- [ ] 5.3 Check (the optional Groq smoke run: skipped, optional):
  - `pnpm check`, and evals `test:integration` on a throwaway PostgreSQL bound to 127.0.0.1;
  - `paneloom-eval run` (scripted) on this branch and on `main` into two directories. `report.md` and stdout must be byte-identical. In `report.json`, `diff` must show only the added `alternative` and `anyOf` keys: paste a summary of that diff into the body.

  The lead may, once, do a free Groq run (`--provider openai-compatible`, free tier, two cases, `--repeat 2`, `--debug-raw`) to see real `error` runs and records. It is optional and not a gate; nothing from it is committed.

## 6. Tester (black-box, from the specs only)

- [x] 6.1 The tester writes black-box tests from the specs only, never reading `packages/evals/src` or `packages/model/src`:
  - `eval-harness`: "A provider failure is an error", "The report shows errored runs", "An any_of names the alternative that held", "Paths over the runs", "--debug-raw writes every call of every run" (ADDED); "The runner", "The command line", "The raw answers of a run with table selection" (MODIFIED);
  - `eval-measurement`: "Errored runs are counted apart" and "The run that stands for a case".

  Providers are scripted only (`createScriptedProvider` with `ModelError` entries, and a local fake server bound to 127.0.0.1 for the command line). No hosted model, no key.
- [x] 6.2 Cover at least:
  - every code of "The codes", each making an `error` run, and each model code staying `failed`;
  - the selection timeout fallback that still passes;
  - `attempts` 2, with a usable try followed by a provider error, and a miss followed by a provider error;
  - `aw-units-by-category-too-deep` with a provider that is down;
  - the exact `Pass rate:` lines with and without `--repeat`, and the byte-identical scripted `report.md`;
  - `alternative` on passed, skipped and nested results;
  - the `anyOf` counts over 5 runs;
  - a record for a run that passed at once, for an errored run and for every run of a repeat.
- [x] 6.3 A bug found is committed as `it.fails("BUG: ...")` and turned on by the fix.

## 7. Closing

- [x] 7.1 Run the full evals suite once on `main` after both pull requests land.
- [x] 7.2 Archive the change (`openspec archive eval-report-honesty`). Before that, check that no other open change modifies "The runner", "The command line" or "The raw answers of a run with table selection". If one landed in the meantime, rebuild the MODIFIED text on it.
- [x] 7.3 Remove the worktrees and branches of this change once merged.
