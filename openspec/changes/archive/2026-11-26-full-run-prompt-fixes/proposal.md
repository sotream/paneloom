## Why

The full billed run of 25 November on `main` d80d42f4 (Haiku, Sonnet and Opus 5.5, `--repeat 5`) has two prompt regressions; the root causes come from the raw answers of that run:

- **Sonnet asks instead of building** (`crm-filter-by-lead-name` 0/5, `hd-filter-by-ticket-number` 1/5; both 5/5 at `generate@62`). On "Show the number of leads and a filter for the lead name." every answer is a question ("The lead name has more than 50 distinct values, so a filter on it is not possible …"): Sonnet reads the first half of the filter-only line even though the request also asks for a measure. On the ticket case it builds the KpiCard but drops the "more than 50 values" assumption in 4 of 5 runs. The case has gone wrong before whenever the text around this line moved (0/5 at `@33`, 3/5 at `@45`).
- **Haiku answers in words where it should ask** (`chat-clarify-vague`, `chat-person-means-owner`, `chat-average-value-asks`, each 4/5; 5/5 before). These misses come from the chat room cut of `readable-names-model`. With the words line cut to "Words: { … }. Say plainly what you cannot do.", Haiku twice answered `"outcome": "message"` with a question in the text ("Please say which one you want, owner or lead name"). With "A question is the whole answer and has exactly this form." gone, 5 of 75 first chat attempts wrapped the question as `{"outcome":"clarification","clarification":{…}}`. One of them went to `chat-repair`, came back as words and failed. `prompt-diet` had measured and fixed the same wrapping.

The owner approved both fixes on 2026-11-25.

## What Changes

- **Generate filter-only line** (`model-prompt`, MODIFIED "The prompt says when not to build a Filter"; `generate`, `repair`, `edit`, `edit-repair`, question allowed): `build that and follow the Filter rule above` becomes `build that with no question and follow the Filter rule above` (+17 characters). The chat filter-only line is not touched.
- **Chat words line** (`model-prompt`, MODIFIED "The chat rules are cut for room" of `readable-names-model`; `chat` and `chat-repair`, question allowed): `- Words: { "outcome": "message", "text": <string, at most 400 characters> }. Say plainly what you cannot do.` becomes `- Words: { "outcome": "message", "text": <string, at most 400 characters> }, only in case (3). Say plainly what you cannot do.` (+18). The decision line already names case (3).
- **A wrapped chat question is read as a question** (`output-parsing`, ADDED): in a chat turn an answer `{"outcome":"clarification","clarification":{…}}` with exactly these two keys counts as the clarification `{"clarification":{…}}`. The same shape rules and the same `invalid_clarification` causes apply. There is no prompt cost. Generate and edit are unchanged.
- **Ids** (`prompt-builder`, ADDED): the four question-allowed tables move to `generate` 99 to 102 and chat 97 to 100. The four others keep theirs.
- **Lengths and room** (`prompt-builder`, ADDED): the 28 question-allowed messages grow by 17 (`generate` and its kin) or 18 (chat kinds). No bound moves: the longest messages are 79.20 % (80 % bound) and 80.71 % (82 %). The shop chat room is 20 289 / 20 159 / 20 159 (at most 20 300), with a least spare of 4 211 (at least 4 200).
- **Measurement**: a billed targeted rerun (Sonnet filter set, Haiku chat set, with guards) and a free Groq check.

## Impact

- Specs: `model-prompt`, `prompt-builder`, `output-parsing`.
- Code: `packages/model/src/prompt.ts` (two phrases, four version tables, comment), `packages/model/src/types.ts` (`PromptId`), the chat answer reading (`packages/model/src/flow.ts` / `parse.ts` / `chat.ts`, wherever the chat turn reads its answer); the tests that pin a line, length, hash, id or room; `docs/model.md`, `CHANGELOG.md`.
- Unchanged: `select.ts` (`select@3`), the chat filter-only line, the catalog text, `promptLimits`, the validator, generate's parsing.
- Order: build after `readable-names-model` is on `main` (it is, #682). Archive after `readable-names-model`, because the MODIFIED "The chat rules are cut for room" is its ADDED requirement. "The prompt says when not to build a Filter" is the living text; no open change modifies it.
