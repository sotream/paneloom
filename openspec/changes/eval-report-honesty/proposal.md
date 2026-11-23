## Why

Two things in the eval reports make root-cause work harder than it should be.

1. **A provider failure counts as a model miss.** The runner turns a failed generation into a failed `status` check, whatever the cause. A Groq 429, a timeout or an unreachable host is then counted as `failed`, next to real model misses. It lowers the pass rate for the wrong reason, adds noise to `issueCodes`, and costs RCA time. It can also pass a case: `aw-units-by-category-too-deep` accepts `status_in` `failed`, so it passes when the provider is down.
2. **`--debug-raw` misses the runs we need, and the report does not say which `any_of` path held.** `onRaw` is called only for a run that failed or needed a repair. A run that passed at its first attempt is never written. Three records had to say "not recorded" for this reason:
   - `docs/eval-runs/eval-case-fairness/README.md`: "the alternative taken by a passing run is not recorded";
   - `docs/eval-runs/prompt-rules-mixed-value-and-entities/README.md`: views reading "not available";
   - `docs/eval-runs/real-schema-adventureworks/README.md`: `aw-headcount-by-department` "the path, view or tables, was not recorded".

   An `any_of` result also says only `passed`, or, on failure, one 200-character line that is often cut.

## What the code does today (read from `main` at 6752d0e2)

- **Failure codes.** A failed generation carries `error.code`. Two groups exist.
  - **Provider and setup codes:** exactly the 12 `modelErrorCodes` of `@paneloom/model`: `provider_unreachable`, `provider_timeout`, `provider_cancelled`, `cancelled`, `provider_http_error` (every non-2xx status, 429 and 5xx included; the status is not passed on), `model_not_found`, `provider_bad_response`, `response_too_large`, `remote_not_allowed`, `invalid_config`, `invalid_input` and `prompt_too_large`. The selection call ends a run with one of these (its trace outcome is `provider_error`). A selection timeout falls back to the filter and the run goes on.
  - **Model answer codes:** the parse codes (`empty_output`, `not_json`, `invalid_json`, `prose_around_json`, `multiple_json`, `json_too_large`, `answer_cut_off`, ...), `clarification_not_allowed`, the validation issue codes, `invalid_dashboard`, `no_valid_widgets`, `empty_dashboard`, and the chat flow's own codes.
- **A provider error ends the call.** `runEngine` does not retry after a provider error. With `GENERATE_ATTEMPTS` above 1, a later try that hits a provider error keeps an earlier usable answer. So "a provider error, then an answer" happens in two ways: a selection timeout followed by step 2, or an earlier usable try followed by a later try that hit a provider error.
- **`--debug-raw` gaps.**
  - It skips every run that passed at its first attempt.
  - `runOutcome` is never `error`: a run that threw is written as `failed`.
  - Apart from that, calls and records line up: one call per trace entry, the selection first. `edit-repair` is not used by the runner, and chat uses one engine.
- **Repeats.** The case entry is the worst run, with an error before a failure. A case with one 429 and four model misses therefore shows `error` with no checks, and its misses drop out of `## Failures`.

## What Changes

- **Provider failures are `error` runs** (`eval-harness`, ADDED "A provider failure is an error").
  - A run whose final result is `failed` with one of the 12 `modelErrorCodes` is an `error` run: `error` `{ code, message }`, `result` `"failed"`, `checks` `[]`.
  - Model answer codes stay `failed`, judged by the checks as before.
  - Only the final result counts. A selection timeout followed by an answer counts normally. A usable earlier try that is kept counts normally too.
  - The runner still never throws for this.
- **Repeats** (`eval-measurement`, ADDED "Errored runs are counted apart").
  - `runs` counts every run. `passedRuns` counts the passed ones. The pass rate stays `passedRuns / runs`, so errors are never hidden.
  - New fields, present only when above 0: per case `erroredRuns` and `errorCodes`, and `summary.erroredRuns`.
  - `issueCodes` counts failed runs only (`run_failed` moves to `errorCodes`).
  - The case entry is the first failed run, then the first errored run, then the last passed run.
  - `compare` is unchanged: an errored run counts as not passed.
- **The report shows errored runs** (`eval-harness`, ADDED). When there is an errored run:
  - the `Pass rate:` line in `report.md` and on stdout ends `, <n> errored)`, for example `Pass rate: 80.0% (8/10 runs, 1 errored)`;
  - an error line names its code;
  - a table `## Error codes in errored runs` follows.

  The exit code is unchanged (1).
- **`any_of` names its path** (`eval-harness`, ADDED "An any_of names the alternative that held" and "Paths over the runs").
  - A passed or skipped `any_of` carries `alternative`, the 1-based index of the alternative that held.
  - A failed one carries `alternatives`: one `{ type, detail }` per alternative, the first failed check of each. `report.md` shows them briefly.
  - Each case with a top-level `any_of` gets `anyOf`, a count of runs per alternative.
- **`--debug-raw` writes every call of every run** (`eval-harness`, ADDED, and MODIFIED "The raw answers of a run with table selection").
  - Every run is written, passed ones included, with one record per model call in call order.
  - Each record carries `attempt`, `promptId`, `attemptOutcome` and `text`; a value is `null` where the trace has no entry for the call.
  - `runOutcome` can be `error`.
- MODIFIED "The runner" and "The command line": their provider-failure text and scenarios.

## Golden outputs

- No committed test file pins a whole report. The "byte-identical across two runs" scenarios still hold.
- Scripted `report.md` is byte for byte unchanged: every case passes, so no new line appears.
- Scripted `report.json` changes, but only by adding fields:
  - `alternative` on each `any_of` check result;
  - `anyOf` on each case with a top-level `any_of`.

  No other field changes, and `erroredRuns`, `errorCodes` and `summary.erroredRuns` are absent.
- Committed records under `docs/eval-runs/` are not edited. `compare` still reads them, because every new field is optional.

## Decisions for the owner (recommendations in brackets)

1. **Errored runs in the pass rate.** [Keep `passedRuns / runs`, with the errored count printed beside it.] Leaving errors out would raise the rate whenever the provider is flaky. A run with errors is re-run, not explained away.
2. **`provider_bad_response` is an error.** Anthropic also uses it for a refusal and for `max_tokens`, which are model behaviour. [Accept for now. Both are rare, and the message in `## Failures` names them. A follow-up can give a refusal its own code.]
3. **A model miss followed by a provider error on the retry** (`GENERATE_ATTEMPTS` 2, no usable first try) ends as the provider's code, so it is `error`. [Accept: the model was denied its retry, so the run cannot judge it.]
4. **`compare` treats an errored run as not passed.** [Keep. The one `--rerun` covers a case that dropped because of errors.]

## Impact

- Code: `packages/evals/src/runner.ts`, `report.ts`, `checks.ts`, `run-cli.ts`. No change to `packages/model`.
- Docs: `docs/model.md` (`--debug-raw`, report fields), `CHANGELOG.md`.
- No prompt change, no case change, no billed run. Verification is scripted. One optional free Groq smoke run.
- Archive order: no other open change modifies these requirements.
