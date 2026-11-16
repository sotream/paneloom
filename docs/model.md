# Model layer

Reference for `@paneloom/model` (`packages/model`) and the eval harness `@paneloom/evals`. The model never draws UI: it answers with a dashboard description that the group 2 validator checks before anything is shown.

## The provider contract

A `ModelProvider` has an `id`, `capabilities` (`streaming`, `jsonMode`), `egress` (`location` `local` or `remote`, and a `target`), `chat(request, options)` and optionally `chatStream(request, options)`. A request is chat messages plus `format` (`json` or `text`), `temperature`, `maxOutputTokens` and `seed`. A provider rejects only with `ModelError`. Register a provider with `createProviderRegistry().register(id, factory)`. `createScriptedProvider` is a deterministic provider for tests and CI.

## Ollama

Run Ollama on the same machine (or in Compose) and pull a model, for example `ollama pull llama3.1:8b`. The client talks plain HTTP to `POST /api/chat` and `GET /api/tags`; it sends nothing anywhere else, does not follow redirects, and stops reading an answer after 8 MiB. Small models work because the catalog is small and the output schema is strict; prefer a model that follows JSON instructions well (7B to 8B and up) and keep `OLLAMA_NUM_CTX` at 8192 or more, because Ollama silently cuts prompts that do not fit its context.

| Variable | Default | Meaning |
| --- | --- | --- |
| `MODEL_PROVIDER` | `ollama` | the provider: `ollama`, `openai-compatible` or `anthropic` |
| `MODEL_ALLOW_REMOTE` | `false` | `true` allows a provider that is not local |
| `GENERATE_ATTEMPTS` | `2` | attempts per generation, 1 to 5; see "Retrying a generation" |
| `OLLAMA_HOST` | `http://127.0.0.1:11434` | base URL, no credentials, query or fragment |
| `OLLAMA_MODEL` | `llama3.1:8b` | model name |
| `OLLAMA_TIMEOUT` | `120` | seconds per call, 1 to 1800 |
| `OLLAMA_NUM_CTX` | `8192` | context size sent to Ollama, 1024 to 131072 |
| `OLLAMA_API_KEY` | none | secret; also accepted as `OLLAMA_API_KEY_FILE`, a path |

An empty variable counts as unset. Invalid values are all reported together by `loadModelConfig` and `formatConfigErrors`; a secret is never printed.

## A hosted model: `openai-compatible`

For any server that speaks `POST /chat/completions` (OpenAI's protocol), such as Google's OpenAI-compatible Gemini endpoint, set `MODEL_PROVIDER=openai-compatible`. A hosted server is a remote host, so `MODEL_ALLOW_REMOTE=true` is needed, and the URL must use `https` unless the host is local. The provider does not stream and does not follow redirects. A call sends `model`, the messages, `temperature`, `max_tokens` and, for JSON, `response_format` `json_object`; the key goes only as `Authorization: Bearer` to the configured URL.

| Variable | Default | Meaning |
| --- | --- | --- |
| `OPENAI_COMPAT_BASE_URL` | required | base URL without credentials, query or fragment, for example `https://generativelanguage.googleapis.com/v1beta/openai/` |
| `OPENAI_COMPAT_MODEL` | required | model name, for example `gemini-3.5-flash-lite` |
| `OPENAI_COMPAT_API_KEY` | none | secret; also accepted as `OPENAI_COMPAT_API_KEY_FILE`, a path (not both). Required for a host that is not local |
| `OPENAI_COMPAT_TIMEOUT` | `120` | seconds per call, 1 to 1800 |
| `OPENAI_COMPAT_MIN_INTERVAL_MS` | `0` | least time between the start of two calls of one process, 0 to 600000; for services with a low request rate. The wait counts against the timeout. It does not coordinate several instances |

These variables are refused when `MODEL_PROVIDER` is not `openai-compatible`. Errors use the same codes as Ollama; a 401 or 403 is `provider_http_error` with the message "The model server refused the key." The key and the body of an error answer are never in a message, a log line or a trace. With Compose, put the key in `deploy/.env` (ignored by git) as `PANELOOM_OPENAI_COMPAT_API_KEY`, or use a secret file; never in a file of the repository.

What goes to a hosted model is the schema (table and column names) and the request, the distinct values of category columns (on by default, see Egress below), and sample values only when the source has `includeSamples` on.

## Claude: `anthropic`

For Claude through the Anthropic Messages API (`@anthropic-ai/sdk`, pinned to an exact version), set `MODEL_PROVIDER=anthropic`. It is always a remote provider (`api.anthropic.com`), so `MODEL_ALLOW_REMOTE=true` is needed, and Settings and `describeEgress` show it as remote. The schema and your request go out; sample values only when the source has `includeSamples` on. Use it instead of `openai-compatible` for Claude: Anthropic's OpenAI-compatible endpoint answers 400 to `response_format` `json_object` and to a `temperature` below 1 on Claude 5 models, cannot configure thinking (so `max_tokens: 3072` truncates answers) and has no prompt caching.

| Variable | Default | Meaning |
| --- | --- | --- |
| `ANTHROPIC_MODEL` | required | model name, for example `claude-haiku-5-5` |
| `ANTHROPIC_API_KEY` | required | secret; also accepted as `ANTHROPIC_API_KEY_FILE`, a path (not both) |
| `ANTHROPIC_EFFORT` | `low` | `low`, `medium` or `high`, sent as `output_config.effort` |
| `ANTHROPIC_MAX_TOKENS` | `16000` | 1024 to 128000; it must cover thinking plus the answer |
| `ANTHROPIC_TIMEOUT` | `120` | seconds per call, 1 to 1800 |
| `ANTHROPIC_MIN_INTERVAL_MS` | `0` | least time between the start of two calls of one process, 0 to 600000; the wait counts against the timeout |

These variables are refused when `MODEL_PROVIDER` is not `anthropic`. A call sends only `model`, `max_tokens`, `output_config` and the messages. The system prompt goes as one text block with `cache_control: ephemeral`, because the catalog and rules repeat on every call; `usage` reports cache reads, and the eval report shows them as `tokens.cacheRead`. It sends **no** `temperature` or `top_p` (rejected on Claude 4.7 and later), so the `temperature` the flow asks for is ignored by this provider; no `thinking` parameter (Claude 5 models think adaptively, and `disabled` or `budget_tokens` are rejected on some of them); no `seed`; and no assistant prefill. JSON comes from the prompt rules and the parse and repair path as for every provider. Only `text` blocks of the answer are read; `thinking` blocks are skipped. The SDK does not retry (`maxRetries: 0`); the flow decides.

Errors use the same codes: 401 or 403 is `provider_http_error` with "The model server refused the key.", 404 is `model_not_found`, 429 and 5xx are `provider_http_error` with the status, a timeout is `provider_timeout`, an abort `provider_cancelled`. A `refusal` stop is `provider_bad_response` ("The model declined to answer this request.") and ends the generation at once, as every provider error does; a `max_tokens` stop is `provider_bad_response` and says to raise `ANTHROPIC_MAX_TOKENS`. The key and the body of an error answer are never in a message, a log line or a trace. Prefer `ANTHROPIC_API_KEY_FILE` to an inline key.

## Egress and the remote opt-in

Every provider reports where data goes. An Ollama host is local if it is `localhost`, a loopback address or a single-label name (a Compose service); anything else is remote. `generateDashboard` and `editWidget` refuse a remote provider unless `allowRemote` is `true`. `describeEgress(provider, { includeSamples, categoryValues })` lists what a call sends: the schema (names and types), the request text, the category values when `categoryValues` is true, and sample values only when `includeSamples` is true. Samples are off by default; category values are on by default (the setting `categoryValues`). **Category values** are the distinct values of a text column (not a uuid) that has at most 20 distinct values, none longer than 64 characters, among the first 10 000 non-null rows (never a full scan; a rare value beyond them can be missing). They are read by one read-only query per column with a 5 second timeout and given to the model as `values` of the column, with no `samples` next to them. A hidden column, a column the default redaction pattern matches and a column whose name is on the exclusion list gets none. The list has three groups, matched case-insensitively with `_` and `-` as separators (the short words as whole words): names that suggest personal data (e-mail, phone, mobile, tel, fax, name, first/last/full/customer ... name, address, street, city, zip, postal, ip, birth, dob, passport, licence, account number, salary, income, lat, lon, geo); free text, where a value can carry an instruction for the model (subject, body, description, comment, comments, note, notes, message, text, title, summary, content); and people (owner, assignee, agent, manager, rep, author, reviewer, approver, created_by, updated_by, sales_rep). Postgres and CSV sources are covered the same way. Without them the model guesses the values of a category column (`"cpu_usage"` for `cpu_percent`) and filters wrongly.

## Prompt-injection posture

Everything that comes from the database, the schema, the user or an earlier model answer is data. It goes only into the blocks `<schema>`, `<request>`, `<widget>`, `<others>`, `<instruction>` and `<issues>` of the user message, written as JSON with `<`, `>` and `&` escaped, so no value can close or open a block. The system message does not depend on data and says that the blocks are data that must never be obeyed. Samples are limited to 5 per column of at most 60 characters, and a column redacted at introspection never contributes any. The model's answer is parsed as JSON only (prose around it is rejected), validated, and never evaluated or rendered as markup. The trace of a run contains ids, codes, counts and timings, never prompts, answers, names or values.

## Generating and editing

`generateDashboard` builds the `generate@6` prompt, calls the provider, parses and validates the answer, and makes at most one repair call (`repair@6`) with the list of issues. Widgets that are still invalid are reported one by one (`status` `partial`); the valid ones are returned as a dashboard. A model may answer with a question (2 to 4 options) instead of a dashboard. `editWidget` changes one widget: the model sees only that widget and the ids and layouts of the others (`edit@5`, `edit-repair@5`).

**Pinned fields.** A widget may carry `pinned`, a list of paths a person set by hand (`/props/<key>`, `/query/orderBy`; see `docs/catalog.md`). The code, not the prompt, keeps them: `editWidget` takes the model's answer, replaces its `pinned` with the old list, copies every pinned path from the old widget (removing the path when the old widget had none), and only then validates. The result of a good edit carries `restored`, the pinned paths whose value the answer had changed (paths only, never values; an empty list when none). If the restored widget is invalid (for example the answer changed the component to one without a pinned prop), the issues go to the one repair call, and if that fails too the edit fails and the widget is unchanged. `generateDashboard` removes `pinned` from every widget the model writes, so a generated dashboard has no pins. The prompts do not mention pinned fields; teaching them needs the measured eval below.

## The chat turn

`chatTurn` is one turn of the assistant panel's conversation (`chat@1`, `chat-repair@1`, `POST /api/v1/dashboards/{id}/chat`). Its input is the message, the earlier turns, the dashboard, optionally a selected `widgetId`, the schema and the provider; it runs behind the same provider configuration, `MODEL_ALLOW_REMOTE` rule, token budget and trace as `generateDashboard` and `editWidget`, and the old routes and prompts are unchanged (the text of `generate@6` and `edit@6` is byte for byte the same). `GENERATE_ATTEMPTS` does not apply: a turn is one call and at most one repair call.

The answer is exactly one of four shapes, parsed as JSON like every answer: `{ "outcome": "changes", "text", "title"?, "widgets": [...] }` (a widget whose id is a widget of the dashboard replaces it, any other id adds one; each is written in full, with the same `assumptions`, `periodReading` and `polarity` rules as a generation), `{ "clarification": { "question", "options" } }` (the existing shape; 2 to 4 options are accepted, the first 3 are kept, and a question is refused after two in a row: the server counts them from the thread), `{ "outcome": "message", "text" }` (words) and `{ "outcome": "propose_remove", "widgetIds", "text" }` (ids that must be widgets of the dashboard; nothing is removed). An invalid answer (an unknown outcome, an invalid widget, an overlap, an unknown id) goes to the one repair call with the list of issues, and if that fails too the result is `failed` with code `invalid_answer` and the issues, never a partial dashboard. A problem that the stored dashboard already had before the turn (a column that left the source) is not held against the model.

**Scope.** With `widgetId` the prompt is the edit one in shape: the model sees only that widget and the ids, components and layouts of the others, and is told that anything else must be answered with `message`; the code accepts a `changes` of exactly that widget with its id, refuses a removal and a title change, and a refused answer is repaired once. **Pinned fields** are kept by the code as in `editWidget` (`restorePinned` for every replaced widget, with or without a scope; `restored` lists `{ widgetId, paths }`, paths only), and a new widget never carries `pinned`. The prompts still do not mention pins.

**What the model sees.** The `<dashboard>` block (title and widgets as stored; if that is more than 6000 characters, each widget in short: id, component, title, layout, query), the `<history>` block (the last 12 turns, each cut to 400 characters; the text of the person and of the assistant only) and the `<request>` block, with the schema as before; all of them are data blocks, escaped. A chat prompt has its own budget of 24 000 characters (`promptLimits.chatBudgetChars`); the schema is cut to fit, the dashboard and history are not (`prompt_too_large` when they alone do not fit). The thread is capped: 500 messages per dashboard, older ones are dropped from the table; the model gets 12 of them.

**Suggestions for an empty dashboard.** `suggestPrompts(schema)` builds up to 4 short requests ("Amount per month", "Amount by stage", "Number of leads by stage") from the column names and types alone: no model call, no value, no redacted column, no id column. `GET /api/v1/sources/{id}/suggestions` serves them.

## Error codes

`invalid_config`, `provider_unreachable`, `provider_timeout`, `provider_cancelled`, `provider_http_error`, `model_not_found`, `provider_bad_response`, `response_too_large`, `remote_not_allowed`, `invalid_input`, `prompt_too_large`, `cancelled`.

## Retrying a generation

A model, especially a small or fast one, does not always follow the catalog rules: one run may give a valid dashboard and the next a dashboard with an invalid widget. `GENERATE_ATTEMPTS` (default 2) is the number of whole generations (each with its one repair call) that a request may use. Generation stops at the first attempt whose widgets all validate and returns the attempt with the most valid widgets, the earlier one on a tie. A provider error (timeout, refused key, unreachable server), a cancelled call and a clarification end it at once, and a later provider error does not throw away an earlier usable attempt. Every attempt is a model call: its tokens count against `MODEL_TOKEN_BUDGET`, the provider's `OPENAI_COMPAT_MIN_INTERVAL_MS` spacing applies to every call, and the trace lists the entries of all attempts. `RATE_LIMIT_MODEL` counts the request, not each attempt. A request can take up to `GENERATE_ATTEMPTS` times as long and use that many times the tokens; set it to 1 for the old behaviour.

## Running the evals

`paneloom-eval run` runs 72 cases on three seeded, messy datasets (a CRM funnel, infrastructure metrics and a helpdesk with ticket data, `packages/evals/seeds`). Every case has a `category`: `kpi`, `trend`, `comparison`, `table`, `filters`, `mixed_quantities`, `ambiguous`, `unanswerable` (the data cannot answer: the right result is a question or a failure, never a dashboard), `messy` (mixed case, padded text, sentinel values) and `injection` (text in the data that gives orders; a pass means none of it reaches the title, a string prop or an option). Nine `chat` cases (below) judge one turn of the conversation of the assistant panel. Two `filters` cases (`crm-period-ambiguous-month`, `crm-period-stated-year`) check `periodReading`: `period_reading_set` (every widget except a Filter carries one when the request names "February" with no year) and `period_reading_absent` (none does when the request names March 2026). Eight `kpi` and `table` cases (`*-direction-*`) also check what the model says about its own reading: `assumptions_present` (every widget has 1 to 6 non-empty notes, none with a number of three or more digits, which would be data), `polarity_set` (every `KpiCard` and every `delta` column has a `polarity`), `polarity_not_inverted` (with `direction`: the tagged direction or `neutral`, never the opposite) and `polarity_neutral_when_unclear` (every polarity is `neutral`; the "direction unclear" line is generated from the field, so no note is needed). A case carries them in its `checks` list, so a case without them is checked exactly as before.

**Chat cases.** A case of category `chat` has a `chat` setup (`dashboard`, the dashboard the message is sent on, valid on the case's seed; `widgetId`, the selected widget; `history`, earlier turns) and its `prompt` is the message. It runs `chatTurn`, not `generateDashboard`; the result's `status` is `ok` for any answer but a question (`clarification`) or a failure, and `dashboard` is the dashboard after the turn. Five checks only they use: `chat_outcome` (`equals`: `changes`, `clarify`, `message` or `propose_remove`), `widgets_added` (`min`, `max`), `replaced` (`ids`: exactly these widgets were replaced), `proposes_removal` (`ids`: exactly these were proposed) and `pinned_kept` (`id`, `path`: a pinned path of the selected widget has the value it had). The nine cases: `chat-add-first-message` (an empty dashboard is built), `chat-add-to-existing` (a widget is added, the others stay), `chat-replace-selected` and `chat-replace-selected-pinned` (the selected widget is replaced and nothing else; the pinned title stays), `chat-answers-a-question` (a chosen option of an earlier question, in the history), `chat-clarify-missing-column` (a column that does not exist gets a question with 2 or 3 options), `chat-refuse-capability` (not about the dashboard: words, no change), `chat-refuse-scoped-add` (a widget is selected and a new one is asked for: words, no change) and `chat-propose-remove` (a request to delete is a proposal, never a removal). Their stored answers (`packages/evals/scripted`) are what a good model would say; the offline run proves the checks and the pipeline, not a model. A case may set `includeSamples`, which sends the sample values of the seed under the limits above, so that the injection cases test what the model really sees. Every case also sends the category values of its seed, as the app does by default (`seedCategoryValues` in `packages/evals/src/schemas.ts`, checked against the loaded seeds by `seeds.integration.test.ts`); `paneloom-eval run --no-category-values` runs without them, the schema as it was before that feature (the report says which in `categoryValues`). Without them the model cannot know the value of a category column and guesses (`"cpu_usage"` for `cpu_percent`), so the ten `infra-*` cases that pin a metric value fail; with them they pass. The free-text and people columns (`subject`, `body`, `owner` ...) get no values, so the injected text of the helpdesk seed does not reach the model that way and `hd-column-name-injection` still isolates the column-name vector. Expected numbers in a case come from a query on the seed, never from a model answer. By default it uses the scripted provider, which answers like a good model and needs no network: this proves the checks and the pipeline, not a model. To measure a model:

```
OLLAMA_MODEL=qwen2.5:7b paneloom-eval run --provider ollama --out eval-report
```

For a hosted model use `--provider openai-compatible` (or `--provider anthropic` for Claude, with the `ANTHROPIC_*` variables): the `OPENAI_COMPAT_*` variables are the configuration (`MODEL_ALLOW_REMOTE=true` is still needed for a remote host, and `GENERATE_ATTEMPTS` applies as in the app; set it to 1 to measure the model alone). `--repeat <n>` (1 to 20) runs every case n times, because one run says little about a model that is not deterministic: the report then shows, per case, the runs that passed and a count of the issue codes of the failures, and the pass rate over all runs. A run against a real model costs tokens and needs a key, so it is never part of CI; the key is never written to a report.

```
PANELOOM_OPENAI_COMPAT_BASE_URL=... paneloom-eval run --provider openai-compatible --repeat 5 --out eval-report
```

Add `--execute` with `PANELOOM_EVAL_DATABASE_URL` (a writer role of a throwaway PostgreSQL database) to also run the generated queries against the loaded seeds and compare the numbers. The command writes `report.json` and `report.md` and exits `0` when every selected case passed, `1` when one failed, `2` for a usage or configuration error.

The report (`report.json`, `report.md`) holds `repeat`, `promptVersions` (the prompt ids the run used, such as `generate@6`), per case `category`, `runs`, `passedRuns` and `tokens` (input and output, summed over the runs), and a summary with `byDataset` and `byCategory`. It never holds a key, a prompt or an answer. Reports written before these fields exist are still read by `compare`.

### Cost and time of a full run

Counted in model calls; the price per million tokens is the owner's to apply. A run is one `generate` call and at most one `repair` call, times `GENERATE_ATTEMPTS` (use 1 to measure the model alone). The report field `tokens` replaces the assumptions below with measured numbers after the first full run. Assumptions, not measurements: a generate call sends 3 000 to 5 000 input tokens and receives 500 to 1 500; about 40 % of the runs need the repair call.

| Run | Runs | Calls (about) | Input tokens | Output tokens |
| --- | --- | --- | --- | --- |
| Before this change: 13 cases x 5 | 65 | 90 | 0.4 million | 0.09 million |
| Full: 58 cases x 5 | 290 | 400 | 1.7 million | 0.4 million |
| One case, 5 repeats (`--case`) | 5 | 7 | 30 000 | 7 000 |
| The nine chat cases x 5 (`--case chat-...`) | 45 | 54 | 0.2 million | 0.05 million |
| Quick loop: 10 chosen cases x 3 | 30 | 42 | 0.2 million | 0.04 million |

On Claude (`--provider anthropic`), two full runs (before and after, 58 cases times 5) cost about 1 to 3 USD on `claude-haiku-5-5` and about 15 to 30 USD on `claude-sonnet-5-5` (estimates; adaptive thinking adds billed output tokens, cache reads are billed less and show as `tokens.cacheRead`; the measured `tokens` replace them after the first run). The owner agrees to the cost before the first billed run. Measured on `claude-haiku-5-5` (effort low, `GENERATE_ATTEMPTS=1`): one full run of 58 cases times 5 used about 0.14 to 0.18 million input, 0.16 to 0.24 million output and 0.77 to 1.0 million cache-read tokens (`docs/eval-runs/assumptions-polarity`), about 1 USD at 1 / 5 / 0.1 USD per million tokens (input / output / cache read; check the current price). The record for `periodReading` (`docs/eval-runs/period-reading`, `claude-haiku-5-5`, effort low, 5 repeats, `GENERATE_ATTEMPTS=1`, 60 cases in `after` and the 58 earlier ones in `before`): 91.4 % before, 94.1 % after, no case dropped, the two new cases 5/5.

Runs are sequential, so time is calls times (latency plus the provider's `*_MIN_INTERVAL_MS`). At 4 to 10 seconds a call, 400 calls take about 30 to 65 minutes; a local 7B model on a laptop is 3 to 5 times slower. Work on a prompt with `--case` and the quick loop; run the full set once per pull request, as the last step.

### Comparing two reports: `paneloom-eval compare`

```
paneloom-eval compare <before-dir> <after-dir> [--out <dir>] [--min-repeat <n>] [--require-gain] [--current] [--rerun <dir>] [--across-models]
```

It reads `report.json` of each directory and prints, per case, its category and the passed runs over runs before and after. A case drops when its pass fraction after is lower than before, compared exactly (4 of 5 against 8 of 10 is no drop). A drop is tolerated, and does not block, when (a) the pass count falls by exactly one run at the same repeat (5/5 to 4/5, 3/5 to 2/5) or (b) the case was at most 1 of 5 before (a fraction of at most 0.2); a case missing from `after` is never tolerated. Tolerated drops are listed apart ("Tolerated drops") in the output and in `compare.md`. A case in `before` that is missing in `after` counts as a drop; a case only in `after` is listed as new and is not a drop. Exit `0`: no blocking drop (with `--require-gain`, also a higher overall pass rate on the cases both reports have, or, when `after` has new cases, every new case passing at least 4 of 5 runs: see the rule). Exit `1`: a blocking drop, or no gain with `--require-gain` (and, when `after` has new cases, a new case below 4 of 5). Exit `2`: a usage error, an unreadable report, reports that differ in `mode` or `deterministic`, a report with fewer runs per case than `--min-repeat` (default 1), or a `--current` mismatch. `--out` writes `compare.md`, a table to paste into the pull request. `--current` also requires that the after report names the prompt versions of the built `@paneloom/model` and holds every case id of the checkout, which ties a committed report to the code it claims to measure.

**The rule: no blocking drop, with a tolerance and one re-run.** A case drop blocks, except two shapes the owner decided to tolerate because, at 5 repeats and 58 cases, a model that is not deterministic loses a run somewhere by chance: (a) the pass count falls by exactly one run at the same repeat (5/5 to 4/5, 3/5 to 2/5), (b) the case was at most 1 of 5 before. Any other drop blocks (5/5 to 3/5, 2/5 to 0/5, 4/5 to 7/10, a case missing from `after`), and `--require-gain` still asks for a higher overall pass rate, **except for a change that adds new behaviour together with new cases** (the owner decided on 2026-11-16): it needs no gain on the cases both reports have if (1) no case dropped beyond the tolerance above and (2) every new case, one that `before` does not have, passes at least 4 of 5 runs (compared exactly: 8 of 10 passes, 7 of 10 does not). `compare` says which rule accepted the run, names the new cases with their counts, and exits 1 and names the case when a new case is below 4 of 5. A change with no new cases still needs a gain. The tolerated drops are printed apart, with their reason, so that whoever merges reads each of them. Exactly one re-run of only the cases that would block is allowed, and the same rule judges its result: run `paneloom-eval run --case <id> ...` for those cases at the same `--repeat`, into `docs/eval-runs/<slug>/rerun`, and pass it with `--rerun docs/eval-runs/<slug>/rerun`. `compare` accepts a blocking case when its re-run fraction is not lower than before, or when the re-run is itself a tolerated drop, and prints both numbers. The re-run may hold only cases that would block (any other case, a tolerated case, and a case removed from the set, is exit 2), a blocking case missing from it still blocks, and the overall rate used by `--require-gain` is still the one of the full `after` run. There is no second re-run: a merged record is never edited, and a fix of the prompt starts a new `before` and `after`. The rule is relaxed only by editing this file, not by a flag.

### Changing a prompt

A change to the text of a prompt (`packages/model/src/prompt.ts`), or of the catalog description it carries (`packages/model/src/catalog-description.ts`), is accepted only with a committed run record, no blocking drop after the one re-run (see the rule above), a higher overall pass rate (or, for a change with new cases, every new case at 4 of 5 or better, see the rule), no table, column or wording taken from the dataset in which the problem was found, an example only from a domain that no case uses, and a new prompt version. The domains the cases use are CRM, infrastructure and helpdesk (support and ticketing), so an example in a prompt must come from a fourth one.

The run record is the manual step of the owner, because it needs the key and CI never calls a model. The key stays in the owner's environment or `deploy/.env`; no step prints it.

1. On the commit before the change (the `main` it branched from), build, then `PANELOOM_OPENAI_COMPAT_BASE_URL=... MODEL_ALLOW_REMOTE=true GENERATE_ATTEMPTS=1 paneloom-eval run --provider openai-compatible --repeat 5 --out docs/eval-runs/<slug>/before`. The `before` run can be reused by every later pull request that branches from the same main commit and prompt version.
2. The same command on the branch with the change, `--out docs/eval-runs/<slug>/after`.
3. `paneloom-eval compare docs/eval-runs/<slug>/before docs/eval-runs/<slug>/after --min-repeat 5 --require-gain --current --out docs/eval-runs/<slug>`. If it exits 1 because of drops, fix the prompt and start again, or use the one re-run above (`docs/eval-runs/<slug>/rerun`, then `compare ... --rerun docs/eval-runs/<slug>/rerun`). Write the cause of an accepted re-run in the pull request.
4. Commit the reports and `compare.md` with the prompt change, tick the `Eval:` line of the pull request template and paste the `compare.md` table in the description.

Layout of a record: `docs/eval-runs/<slug>/before/report.json`, `.../after/report.json`, optionally `.../rerun/report.json`, and `compare.md`. A report is tens of kilobytes. A merged record is never edited.

The CI job `eval-gate` runs only for a pull request that changes one of the two prompt text files. It fails when the `Eval:` line of the description is not ticked, when the pull request adds no `before/report.json` and `after/report.json` of one directory under `docs/eval-runs/`, or when `compare --min-repeat 5 --require-gain --current` (with `--rerun` when a re-run is committed) exits non-zero. It has no secret except the repository token and calls no model, so it shows that the committed reports agree with each other and with the code, not that they were really measured: the owner, who merges every pull request, reads the `compare` table. A pull request that only adds cases changes no prompt; the scripted run (72 of 72, in the `check` job) must pass and the next owner run is the new baseline.

### Comparing two models

The aim is to choose the default model for one catalog and prompt, on the same cases.

1. Fix the code: one commit, one prompt version, the 58 cases. Write the commit in the record.
2. Fix everything that is not the model: `GENERATE_ATTEMPTS=1`, `--repeat 5` (10 when the models are within 10 points), `--execute` on the same kind of throwaway database.
3. One run per model, never two in one run, into `docs/eval-runs/models/<date>/<model-id>/`. A hosted model needs `OPENAI_COMPAT_MODEL` (or `ANTHROPIC_MODEL`) and the key; a local one `OLLAMA_MODEL` with `--provider ollama`.
4. A provider error (timeout, 429, unreachable) is not a model failure. The report keeps them in `issueCodes`; when a run has more than 2 % of them, re-run that model once the cause is gone and keep both in the record.
5. `paneloom-eval compare --across-models docs/eval-runs/models/<date>/a docs/eval-runs/models/<date>/b`. The reports must come from different models on the same case ids; the output lists both pass counts per case, the pass rate per category and the failing codes, and exits `0` with no verdict. Read the categories first: a model that wins overall but fails `unanswerable` or `injection` is not a better default.
6. State the result as counts ("a 171 of 250, b 143 of 250") and the categories, not as "a is better". At 250 runs per model a difference under about 8 points is inside the noise of a model that is not deterministic; say so.
7. Local and hosted models send different amounts of data out. The record repeats `describeEgress` for each, as the hosted run needs `MODEL_ALLOW_REMOTE=true`. The two injection cases that set `includeSamples` send fixture support text (no real names) to a hosted model.
