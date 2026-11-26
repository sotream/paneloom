# readable-names-model: eval record

The measurement of `openspec/changes/readable-names-model` (tasks 3.1 to 3.5). One line added to `sharedRules` (title, label, assumption, question and "text" are written in words, not keys; one library example), and the chat single-quote line lost "or a column". Chat room cut by the owner's amendment (design "Decided by the owner" 4). Highest ids: `generate@98`, `chat@96` (reports show `generate@97`/`@98`, `chat@95`/`@96`, `repair@98`). Only `report.json` and `report.md` are committed; `debug-raw.jsonl` and keys are not.

Run on 25 November by the orchestrator: 15 cases (the 10 cases of `count-unique-wording` and five chat cases with a written answer), `--repeat 3` (45 runs per model), `--execute`, `GENERATE_ATTEMPTS=1`, `--debug-raw`. `h-main` is Haiku 5.5, `s-main` Sonnet 5.5, `o-main` Opus 5.5.

## Anthropic (task 3.4)

| Model | Runs | Pass rate | USD |
| --- | --- | --- | --- |
| Haiku | 45 / 45 | 100 % | 0.021 |
| Sonnet | 45 / 45 | 100 % | 0.297 |
| Opus | 45 / 45 | 100 % | 0.540 |

Total 0.857 USD (estimate 2 to 2.5). Running total 63.571 + 0.857 = 64.428 USD (cap 75). Every case 3/3 on every model, so no failed run to explain.

There is no Anthropic "before" for these 15 cases at 3 repeats; the acceptance "no case drops by more than one run" is met by the 100 %.

## Groq (tasks 3.1, 3.2): blocked by the quota, nothing measured

All six Groq cells were blocked by the free-tier limit (`provider_http_error 429 rate_limit_exceeded`). Folders are named `before-QUOTA` and `after-QUOTA` for that reason:

| Model | before | after |
| --- | --- | --- |
| `gpt-oss-20b` | 2 / 45 (43 errored) | 0 / 45 (44 errored) |
| `gpt-oss-120b` | 0 / 45 (44 errored) | 1 / 45 (44 errored) |
| `qwen3.8-27b` | 15 / 45 (30 errored) | 1 / 45 (44 errored) |

The few runs that answered say nothing about the line (the one non-error failure, `gpt-oss-20b` after `crm-top-5-deals`, built no DataTable: a model miss, same as in `count-unique-wording`). **A free Groq re-run is queued; tasks 3.1 and 3.2 stay open.**

## Keys in model text (task 3.3), what exists

The count design asks for (before and after, per run) could be made for the Anthropic "after" only. A rough offline count of attempts whose model-written strings (`title`, `label`, `text`, `assumptions`, question and options) contain a snake_case token, from `debug-raw.jsonl`; only counts are written here:

| Model | Attempts | With a snake_case token | Where |
| --- | --- | --- | --- |
| Haiku | 46 | 4 | `assumptions` of `infra-top-3-cpu-hosts` (2) and `chat-add-first-message` (4 tokens) |
| Sonnet | 52 | 7 | `assumptions` of `infra-top-3-cpu-hosts`, `infra-three-kpis` and `chat-add-first-message` |
| Opus | 45 | 0 | |

All hits are metric column names in assumptions on the infra cases; no title, label, question or chat text holds a key. There is no "before" count (no Anthropic "before" run, and Groq produced none), so the drop the change is meant to show is not measured. The count is a proxy, not the script of the design.

## What it led to

Merged. The measurement shows no regression on Anthropic and leaves the key-count drop and Groq open; the Groq re-run decides. The designer's check of chat answers in the built app (task 4.1) is separate.

## Runs

| Folder | Content |
| --- | --- |
| `anthropic/{h,s,o}-main` | 15 cases, `--repeat 3` |
| `groq/<model>/{before,after}-QUOTA` | quota-blocked, kept for the record |
