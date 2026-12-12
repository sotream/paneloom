## Context

- Part 1 reads variants in code (`value-variants`); part 2 makes findings after a turn (`findings.ts`) and stores rules (`value-rules`); a pick is applied by code. The model sees no finding and no rule.
- The model package already has a bounded second call, table selection (`select@3`: 256 output tokens, 30 seconds, names only, a fallback when it fails). The synonym request follows that shape.
- `category-values`: category values go to the model on by default; a column named like personal data gets none (`PERSONAL`, which holds the word `city`). `docs/spec.md` (section 6) says nothing else from the database is sent.

## The owner's decision

Owner decision of 2026-11-16 (relayed by the peer session), to be quoted as it is:

- Profiling and merges (code only, no model): the PERSONAL regex block does NOT apply; only hidden columns (redactColumns / hidden-columns setting) are excluded, so city and name may be profiled and merged. (Done in parts 1 to 3.)
- AI synonyms (slice E, values go to the model): one exception to PERSONAL, `city`, only when category values are on and the column passes the distinct-count cap. name, email, phone, address, zip, lat/lon/geo, people, free text stay blocked.
- Generate, edit, chat unchanged: city values still never go to the model; no prompt or eval change. (For these three prompts. The synonym request has its own prompt and its own eval cases, which this decision's “no eval change” did not foresee: owner decision 3 below.)

Hidden columns never go.

## Decisions

### 1. One column word, one read, one cap

The exception is the word `city` in a column name, split as `PERSONAL` splits (so `billing_city` yes, `capacity` no). “Named or detected”: only named; a content test (“these values look like cities”) would have to read values of an unknown column and send them, which the exception must not do (owner decision 1 below).

The cap: “the distinct-count cap” is read as the cap of category values, 20 distinct keys (after the code's grouping, so `Kyiv`, `kyiv` and `KYIV` are one key) and 64 characters per value. It is the literal reading, the smallest egress, and enough for the dirty cities file (13 values, 6 keys). A real file often has 50 or 500 cities, and then the feature gives nothing; raising it to 100 keys is a one-constant change and an owner decision (owner decision 2, below), not made here.

### 2. A separate request, not part of the dashboard prompt

The request has its own prompt, so the dashboard prompts stay byte-identical and are checked as such. It carries nothing but the values: no table or column name (the model needs none to know a list of cities), no request text, no counts. The representative of each key is sent, not every raw spelling, which keeps it small and the same `kyiv`/`KYIV` never leave twice. The code expands each suggested member back to its raw spellings, and the name is chosen by the code, so a wrong or invented model string can neither become a rule value nor a name.

### 3. Model, size, time, cache

- Model: the one the instance is configured to use for generation (no new setting, no second model to configure or explain in Settings). A dedicated small model is a later option if cost matters.
- Bounds: 512 output tokens (the answer is a short JSON; ten groups of four names fit), 8 seconds, no repair, at most 4 000 characters in.
- When: at the end of a turn, only if the code found nothing to decide, for the first qualifying column that the dashboard reads; at most one request per turn. The request is awaited up to its 8 seconds inside the turn, which is the default; the alternative, to start it without waiting and show the finding after the next turn, is quieter but a person who sends one request would never see it (owner decision 4).
- Cache: memory only, key = hash of the sorted representatives and the prompt id, 60 minutes, 200 entries; “no group” is cached; a failure for 60 seconds. Memory only because the values of a column are not stored by the application (`category-values`), and a request that changes nothing in the data costs one call an hour.
- A failure (timeout, refusal, bad JSON, a budget) is no finding and no message. The person loses nothing but the suggestion.

### 4. A suggestion is a judgement, so it is never bulk

The designer's reason in #1017: “a bulk accept of a mechanical rule (case and spaces) is honest at any size; a bulk accept of a judgement (which spelling is ‘the same’) is not”. Suggestions are therefore one group per finding, never in `Merge all N`, `Review each` or the summary card, and carry the note “Suggested by AI. These may be the same place.” A rule made from a suggestion is an ordinary rule (same Choices line, marker, Undo): the person's confirmation is the decision, and the activity says it began as a suggestion. Her rejected item “a ‘let the model merge’ button for large files” stands: nothing here merges without a pick.

### 5. Settings tell the truth

`category-values` “What Settings says” said: never from columns that look personal. It now names the exception, and a second line “City names” follows the same setting; there is no second switch because the owner's decision ties the exception to `categoryValues`. The copy is a proposal for the designer.

### 6. Cost

One request: about 600 to 1 000 input tokens (the fixed text about 400 characters plus at most 20 values), at most 512 output tokens, typically 100. At the prices of `docs/eval-runs` (USD per million input/output tokens: Haiku 0.10/0.50, Sonnet 2/10) one request costs about 0.0002 USD with Haiku and about 0.003 USD with Sonnet. With the cache, a source costs at most one request an hour per city column while turns continue, so a month of work is cents, not dollars. A local model costs nothing.

### 7. Evals

The synonym suite is separate from the dashboard suite and its gate, because it measures a different prompt and `eval-measurement` compares dashboard pass rates. Rule of `eval-measurement` “Rule for changing the generate prompt” is followed in spirit: a committed run record under `docs/eval-runs/value-synonyms-ai/` with `--repeat 5` for Haiku and Sonnet; every failed case gets a root cause (owner rule), fixed or explained; no case copies the file in which a problem was found beyond the cited rule. A billed run needs the owner's budget OK first and is never started by an implementer.

## Open questions

Owner decisions (security, prompt, budget):

1. **Egress.** May the values of a column named `city` go to the configured model, in a separate request, under the owner's decision of 2026-11-16? This change takes it as given and writes it into `docs/spec.md`; it needs a fresh yes because CLAUDE.md says the spec decides. Default: yes, as decided on 16 November.
2. **The cap.** 20 distinct keys (literal) or 100? Default 20.
3. **A new prompt and eval cases** although the decision said “no prompt or eval change”: it meant the dashboard prompts. Default: the synonym prompt and suite are allowed; the dashboard prompts do not change.
4. **Latency.** Await 8 seconds in the turn, or show the finding after the next turn? Default: await.
5. **Budget** of the billed synonym run: about 0.3 USD for the 14 cases, 5 repeats, Haiku and Sonnet; at most 1 USD with a diagnostic rerun.

Defaults chosen, for the designer's review:

6. The copy: “Suggested by AI. These may be the same place.”, “City names: sent”, the sentence of the Settings line, “(suggested by AI)” in Activity.
7. Typos are not grouped (they are not synonyms; “fix typos” keeps the honest “not supported yet” reply).
8. A suggestion that includes a rule's name is offered as `Add to “<name>”`.

## After the first billed run (12 December)

Haiku 70/70, Sonnet 63/70. Two separate things, found by root cause (owner rule):

### Code fix: the answer may have prose around the JSON

Sonnet wraps the JSON object in an explanation although the prompt forbids it (for example an explanation before `{"groups": ...}`, or a "Wait, ..." after it), so a strict whole-text parse returned `invalid`. The prompt is not changed (a prompt change needs a new estimate); `parseSynonyms` now accepts exactly one top-level JSON object with the single key `groups` inside surrounding text (zero or several is invalid). Member, duplicate, group-count and shape checks are as strict as before.

### Eval-case fix: two cases were unfair

- `syn-typos-left-alone`: `Lviw` is a plausible transliteration, not a typo, so grouping it with `Lviv` is defensible. Replaced by `Lvib`, an unambiguous typing mistake. `Lvvi` stays.
- `syn-abbreviation`: `New York` is ambiguous (the city or the state), so leaving it out of the group is right. The values are now `NYC`, `New York City`, `Boston` and the expected group is `NYC`, `New York City`.

These change the cases, not the prompt or the pass criteria; the earlier runs of those two cases are not comparable with the new ones.
