## Context

The RCA of the Groq runs: `gpt-oss-20b` and `gpt-oss-120b` count a `"unique": true` id with `count_distinct` where the case expects `count` (5 misses; the same pattern in older runs). The rule is in the data-check line of `SIGNAL_RULES` (`packages/model/src/prompt.ts`): `... with "duplicates" use count_distinct and an assumption that a repeated value is counted once; with "unique" count rows, not count_distinct.` The `duplicates` half names its aggregation; the `unique` half says "count rows", which a model may read as "count the rows by their id" and map to `count_distinct`. The example line shows only `count_distinct` (`loan_ref` with `duplicates`).

The same wording exists nowhere else: `SIGNAL_RULES` is used through `sharedRules` by generate, edit and chat, and `select.ts` has no data-check line.

## Decisions

1. **Name the aggregation.** `count rows` becomes `use count`, the `agg` value of the query line, in the same form as the `duplicates` half (`use count_distinct`). -1 character, so every bound holds with more room (data checks 18 spare, both 13).
2. **No unique example.** An example "how many members? with member_id "unique" is count" would cost about 60 characters per message; the wording is tried first. If the Groq "after" still misses, an example is the next step (Open questions).
3. **Ids.** Only the four data-check tables move (the line is `[S]`). The pattern of `join-depth-and-names`: next free numbers, old ids stay in `PromptId`.

## Measurement

- **Groq, free**, `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `--provider openai-compatible`, `MODEL_ALLOW_REMOTE=true`, `GENERATE_ATTEMPTS=1`, `--repeat 3`, `--execute`, `--debug-raw`, `OPENAI_COMPAT_MIN_INTERVAL` as in `2026-11-21-models`. Cases: the 10-case overfit set of `group-by-identifier` (`crm-total-leads`, `crm-leads-per-month`, `crm-funnel-by-stage`, `crm-top-5-deals`, `infra-top-3-cpu-hosts`, `crm-created-in-month`, `infra-three-kpis`, `crm-ambiguous`, `chat-add-first-message`, `shop-customer-order-totals`), which holds the three count cases. "Before" on `main` before the implementer's pull request, "after" on `main` with it.
- **Anthropic, billed**: the 24 cases of `join-depth-and-names` design 7 on Haiku, Sonnet and Opus 5.5, `--repeat 5`, `--execute`, `GENERATE_ATTEMPTS=1`, `--debug-raw`, `aw-*` through `scripts/adventureworks.mjs`. Estimate: the same 24 cases cost 5.51 USD in `join-depth-and-names` run1. Budget: cap 75 USD, stop at 72, spent 57.67 before this change.
- **Acceptance**: on Groq, the three count cases do not drop on any model and the `count_distinct`-on-unique misses go; no other case drops by more than one run. On Anthropic, no drop below the latest record. Every miss gets a root cause.

## Open questions

1. If `gpt-oss` still answers `count_distinct` after the change, add a `unique` example to the example line (about +60 characters, still within the bounds)? Recommended: yes, as a follow-up change with its own ids.
