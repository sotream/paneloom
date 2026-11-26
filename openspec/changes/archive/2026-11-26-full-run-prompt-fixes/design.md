## Context

- The source is the RCA of the full run of 25 November (`main` d80d42f4, `generate@91` to `@98`, chat `@89` to `@96`). Sonnet's filter cases were last measured at `generate@62`. Since then, three lines changed in the text they get (`clarifySignalPromptVersions`): the identifier line, "use count", and the readable-names line two lines above the Filter rule. The run does not tell which one tipped Sonnet. The fix makes the filter-only line say plainly that the measure case gets no question, so it does not depend on the lines around it.
- The room is tight. `chat-join-replace-selected` has 29 characters to spare under the 20 300 of `group-by-identifier`. Any text added to `sharedRules`, `TABLE_RULES` or `ASK_RULES` also reaches the chat and breaks the room. So the filter fix goes only in the generate-only filter-only line, and the chat fix is one short phrase.
- Lengths were measured offline on d80d42f4 with the inputs of `prompt-texts.test.ts`, and the room with the scripted provider of `prompt-room.test.ts`, with the new phrases put in.

## Decisions

1. **"with no question", generate only.** Sonnet's miss is in `generate`. The chat filter-only line has the same second half, but no chat case missed, and the chat has 11 characters of room after decision 2. `edit` and the two repairs share the line through `systemMessage` and change with it.
2. **", only in case (3)" instead of restoring the cut words.** The cut phrase was 74 characters; the room has 29. "Case (3)" points at the decision line, which says when words are the answer ("Only when it is a question about the dashboard, or no data could answer it"). This brings back the limit the cut removed, at 18 characters.
3. **Read the wrapped question, do not ask for it in the prompt.** Restoring "A question is the whole answer and has exactly this form." costs 58 characters, which the room does not have. The wrapped form is unambiguous (exactly `outcome` `"clarification"` and `clarification`), so reading it costs nothing and saves the repair. Only the chat turn does this: generate and edit have no `outcome`, and their answer with an extra key stays JSON for the validator, as `output-parsing` "Not a clarification" says. Any other key next to the two, or another `outcome` value, is read as today.
4. **Only the question-allowed tables move.** Both phrases are `[Q]` lines, so with 2 earlier clarifications every message is unchanged and the four tables without questions keep their ids and hashes.

## Measurement

- **Anthropic, billed (approved by the owner, 2026-11-25)**, after the implementer's pull request is on `main`: `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--debug-raw`, static.
  - `claude-sonnet-5-5`: `crm-filter-by-lead-name`, `hd-filter-by-ticket-number`, and the guard `crm-lead-name-filter-only` (a filter-only request must still ask).
  - `claude-haiku-5-5`: `chat-clarify-vague`, `chat-person-means-owner`, `chat-average-value-asks`, and the guards `chat-refuse-capability`, `chat-refuse-scoped-add`, `chat-missing-column-no-candidate` (they must stay words).
  - Estimate: about 0.05 USD for Sonnet and under 0.02 USD for Haiku, from the token sums of the full run. Budget: 80.484 USD spent; cap 95, stop at 92. Check the running total before each model.
- **Groq, free**, later: `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `--provider openai-compatible`, `MODEL_ALLOW_REMOTE=true`, `GENERATE_ATTEMPTS=1`, `--repeat 3`, `--debug-raw`, `OPENAI_COMPAT_MIN_INTERVAL` as in `2026-11-21-models`, on the nine cases above. Groq runs only after `main` has the change (no "before"), as an overfit check.
- **Acceptance**: the three Sonnet cases and the six Haiku cases are 5/5. Every miss, Groq included, gets a root cause; a miss traced to the new text gets a wording fix (new ids) and a targeted rerun within the budget.

## Risks

- "with no question" may make a model also skip the question for a filter-only request. The guard `crm-lead-name-filter-only` measures that.
- Reading the wrapped form hides a model habit. It still shows in `debug-raw` (the raw text is kept), and the trace records the attempt as a clarification.
- After this change the chat room has 11 characters left. The next chat text change has to find room or move the bound.
