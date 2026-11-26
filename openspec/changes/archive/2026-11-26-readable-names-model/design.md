## Context

How names reach the model today (`main` at 408dc728):

- The schema block holds keys only: `sourceSchemaOf` (`packages/model/src/source-schema.ts`) sends a table `name` and each column's `name`, `type` and `distinct`; a hidden column is left out. There is no column label in the catalog (`SourceSchema`) or in the store.
- The model writes every text a person reads: the dashboard and widget titles, a `DataTable` column `label` (1 to 24 characters) and a `Filter` `label`, the assumptions, the chat `text`, a clarification's question and options.
- The only naming rule is in the chat: `- Every "text" is plain words in one line: no double quotes (name a widget or a column in single quotes), no line break, no braces.` It asks for the quoted key the designer rules out.
- `prompt-texts.test.ts` pins the lengths and two bounds: at most 78 % (`generate`, `repair`, `edit`, `edit-repair`) and 81 % (chat kinds) of the length before `prompt-diet`. After `count-unique-wording` the room under 78 % is 8 to 18 characters, so no new line fits without moving the bound.

## Decisions

1. **Tell the model, do not post-process.** A rewrite of model text after the fact (replacing keys with `humanField` names) would touch sentences the code cannot parse and could change their meaning. One rule in the prompt, in `sharedRules`, so generate, edit and chat carry the same words.
2. **No labels in the schema block.** Sending `humanField` names per column would cost characters per column in every prompt and would only teach the model the mechanical name; the model can do better ("Order date" for `ordered_at`). The UI's derived name and the model's label may differ; the stored label wins on screen (`readable-names-ui`).
3. **The wording.** Lists the texts by the names the contract uses (title, label, assumption, question, "text") and gives one example from the library domain the other examples use (`loaned_at`, already in the examples line). 137 characters.
4. **The chat line** drops "or a column" from the single-quote rule: a widget is still named in single quotes (its title), a column in plain words, by the new line.
5. **Move the bounds, not the rules.** 80 % and 82 % keep the bound tight (the longest messages are 79.06 % and 81.47 %) and keep the point of `prompt-diet`; shortening another rule to make room would change behaviour that has its own measurements.
6. **Hidden and personal columns** are not touched: the model never sees them (`sourceSchemaOf`), and the line adds no name.

## Measurement

- **Count of keys in model text**, the number this change is meant to move: for every run, the model-written strings (dashboard title, every string in `props`, assumptions, chat `text`, question and options) that contain a column or table key of the case's schema that has `_` or a capital inside, or any key in single quotes. Counted offline from the saved reports and `debug-raw.jsonl` by a script kept in the scratch directory; only the counts go in the record.
- **Groq, free**: `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `--provider openai-compatible`, `MODEL_ALLOW_REMOTE=true`, `GENERATE_ATTEMPTS=1`, `--repeat 3`, `--execute`, `--debug-raw`, `OPENAI_COMPAT_MIN_INTERVAL` as in `2026-11-21-models`. Cases: the 10-case set of `count-unique-wording` (`crm-total-leads`, `crm-leads-per-month`, `crm-funnel-by-stage`, `crm-top-5-deals`, `infra-top-3-cpu-hosts`, `crm-created-in-month`, `infra-three-kpis`, `crm-ambiguous`, `chat-add-first-message`, `shop-customer-order-totals`) and five chat cases with a written answer (`chat-answers-a-question`, `chat-refuse-capability`, `chat-add-to-existing`, `chat-replace-selected`, `chat-join-add-widget`). "Before" on `main` after `count-unique-wording` and before this change, "after" on `main` with it.
- **Anthropic, billed (approved by the owner, 2026-11-25)**: the same 15 cases on `claude-haiku-5-5`, then `claude-sonnet-5-5`, then `claude-opus-5-5`, `--provider anthropic`, `--repeat 3`, the same flags. Estimate about 2 to 2.5 USD for the three (the 24 cases of `join-depth-and-names` at `--repeat 5` cost 5.51 USD on the three models). Cap 75 USD, stop at 72: check the running total before each model.
- **Acceptance**: the key count drops on every model, and no case drops by more than one run; every failed run gets a root cause, and a miss caused by the new line gets a wording fix (new ids) and a targeted rerun.

## Risks

- The model may write longer labels than 24 characters to avoid a key; the validator already rejects them and the repair path handles it. The measurement counts repairs before and after.
- Questions and options in words may match a filter value less literally; `chat-person-means-owner` checks options by value and is in the regular suite, not in the measured set.

## Decided by the owner (2026-11-25)

1. The bounds move to 80 % (`generate`, `repair`, `edit`, `edit-repair`) and 82 % (chat kinds), as proposed. Measured on `main` at 770c2d22 with `count-unique-wording` merged: the lengths and ids of this change stand (`generate@90` and `chat@88` are the highest ids; with the line the longest messages are 79.06 % and 81.47 %).
2. The billed measurement is approved for Haiku, Sonnet AND Opus 5.5 on the same 15 cases, after the Groq "before" and "after". Budget: cap 75 USD, stop at 72.
3. A `text_excludes` check with schema keys is a follow-up, as a separate change after the measurement.
4. **Chat room cut** (amendment, after implementation pull request #682 failed the room check). The room in force is `group-by-identifier`'s, at most 20 300 characters and at least 4 200 to spare (the living `prompt-builder` text still shows 20 100 and 4 400 from before that change; `main` was already at 20 277 and 4 223). With the new line `chat-join-replace-selected` was 20 403 (spare 4 097) and the two other `shop` chat cases 20 273. The owner chose to cut in the chat prompt, not to shorten the new line (it is in `sharedRules`, so a shorter line would change generate too). Two lines of the question-allowed chat block lose words that repeat another rule, -132 characters, chat and `chat-repair` only:
   - the question example line drops `A question is the whole answer and has exactly this form. ` (-58): the clarification line before it already says `and nothing else`;
   - the words line drops `, only for a question about the dashboard or for what no data could answer` (-74): decision line (3) already says when to answer in words.
   Measured on the implementation branch with the cut: the three `shop` cases 20 271, 20 141, 20 141; the least spare 4 229. Chat with a question allowed is 6 characters shorter than on `main`; the longest chat message is 80.59 % (the 82 % bound stays as decided). The chat ids stay the new ones of this change (not on `main` yet); the hashes of the chat rows are recorded from the cut text. The margin is 29 characters; one more cut, if a later change needs room, is the clarification line's opening (`If the request cannot be done without a choice from the person, reply instead with` to `A question is`, -69).
