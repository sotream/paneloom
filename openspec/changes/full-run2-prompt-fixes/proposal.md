## Why

The second full billed run (25 November, `main` a63cdccc, Haiku and Sonnet 5.5, all tiers including AdventureWorks, `--repeat 5`, execute) was compared with the first (d80d42f4). The previous fixes did their job. Sonnet no longer asks on `crm-filter-by-lead-name`, the self-join exemption holds, and the wrapped chat question is read on the first attempt. Three prompt causes remain. Each comes from the raw answers (`debug-raw.jsonl`):

- **Sonnet puts `assumptions` inside `props`.** This happened in 103 of 473 first-attempt widgets (73 of 464 before), and the repairs went from 80 to 104. The repair message works: 0 of 104 repairs still had it. The first attempt does not see that message. The widget key lists of the contracts (`{ "id", "component", "props", "query", "layout", "confidence" }`) leave `"assumptions"` out; it is only named in a separate line. This also caused `shop-headcount-per-manager` 4/5 and `shop-customer-order-totals` 4/5. A widget whose shape fails never reaches the semantic checks. So the first issue list held only the `unknown_key`. The one repair moved the assumptions out and then hit "Only a delta column has polarity." (a `"neutral"` polarity on a plain column) with no attempt left.
- **Sonnet drops the "more than 50 values" assumption** (`crm-filter-by-lead-name` 3/5 full, 4/5 targeted). In 8 of 10 first answers the KpiCard has generic assumptions ("No leads are excluded."). In 5 of 10, Sonnet then wrote "Wait —" and a second JSON object, which gives the new `multiple_json` errors. Twice that second object was a question, once a Filter. The rule is in the Filter line and the filter-only line, not in the assumptions checklist that the model follows while it writes assumptions.
- **Haiku answers in words where it should ask** (`chat-clarify-vague` 2/5 full, 4/5 targeted; `chat-person-means-owner` 4/5). Every shape of the chat contract starts with `"outcome"`, but the question shape has none. Haiku starts with `{"outcome":"` and then often picks `"message"`. It asks in words ("please name the measure, for example …") or writes an empty text. When it wrote `"outcome": "clarification"`, the answer passed.

The owner approved P1, P2 and P3 of the RCA on 2026-11-25. P4 (naming the chosen table) and P5 (polarity only on delta columns) are not part of this change.

## What Changes

- **P1, `"assumptions"` in the widget key lists** (`model-prompt`, ADDED):
  - the dashboard shape of `generate` and `repair`;
  - the changes shape of unscoped `chat` and `chat-repair`;
  - the replacement widget of scoped `chat`.

  Each list gains `, "assumptions"` (+15 characters). `edit` and `edit-repair` have no key list and do not change for P1.
- **P2, the Filter that is not built in the assumptions checklist** (`model-prompt`, ADDED; every kind): `what is excluded; no number` becomes `what is excluded, a Filter asked for but not built; no number` (+34).
- **P3, the chat question carries its outcome** (`model-prompt`, ADDED; `chat` and `chat-repair`, question allowed):
  - the clarification line shows `{ "outcome": "clarification", "clarification": { … } }` (+28);
  - the decision line says `(2) … reply with a clarification.` where it said `reply with a question.` (+5).
  - The two chat examples keep the plain form `{ "clarification": … }`. Both forms are read the same way, and leaving them costs nothing.
  - `output-parsing` "A chat question that carries its outcome" is MODIFIED: the prompt now shows the wrapped form, and the plain form stays accepted.
- **Ids** (`prompt-builder`, ADDED): P1 and P2 are in every message, so all eight tables move: `generate` 103 to 110, chat 101 to 108. That is 48 new `PromptId`s.
- **Lengths, bounds and room** (`prompt-builder`, ADDED):
  - The prompt-texts bounds hold (80 % / 82 %). The longest are 79.62 % and 81.26 %.
  - The room bounds move. The three `shop` chat cases are now 20 371 / 20 241 / 20 241 characters, so at most 20 300 becomes at most **20 500**. The least spare is 4 129, so at least 4 200 becomes at least **4 000** (the owner's numbers, 2026-11-26).
  - No prompt text is cut. `promptLimits` stays 24 500.
- **Measurement**, billed and approved:
  - the targeted reruns of the RCA (four sets, about 0.7 USD);
  - then a full Haiku and Sonnet run, all tiers including AdventureWorks, `--repeat 5`, execute (about 6 USD);
  - Groq, free, later.

## Impact

- Specs: `model-prompt`, `prompt-builder`, `output-parsing`.
- Code:
  - `packages/model/src/prompt.ts`: three contract strings, the assumptions line, two chat lines, eight version tables and the comment;
  - `packages/model/src/types.ts` (`PromptId`);
  - the tests that pin a line, length, hash, id or room bound;
  - `docs/model.md`, `CHANGELOG.md`.
- Unchanged:
  - `select.ts` (`select@3`), the catalog text, the validator and its messages, the parser, `promptLimits`;
  - the chat examples, the words line, both filter-only lines.
- Order:
  - Build after `full-run-prompt-fixes` and `full-run-check-fixes`, which are on `main`.
  - Archive after `full-run-prompt-fixes`, whose ADDED "A chat question that carries its outcome" this change modifies.
