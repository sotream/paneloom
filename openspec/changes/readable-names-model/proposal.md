## Why

Issue #526, the designer's comment of 24 November: AI answers must use the label, not the quoted key ("Order date", not `ordered_at`), and widget text a person reads names columns in words. Today the chat prompt tells the model the opposite: `name a widget or a column in single quotes`, so chat answers read "I added 'ordered_at' ...". Generate and edit say nothing, and titles, labels and assumptions often carry keys.

This is the model half of #526. The UI half, `readable-names-ui`, ships alone and does not wait for this one.

## What Changes

- **One new line in every system message** (`model-prompt`, ADDED "The prompt names columns in plain words", extending "The shortened system text"), right after the assumptions line, through `sharedRules`: `- Every title, label, assumption, question and "text" names a column or table in plain words ("loan date" for loaned_at), not by its key.` (137 characters, the library domain of the other examples).
- **The chat text line** names only a widget in single quotes: `(name a widget or a column in single quotes)` becomes `(name a widget in single quotes)` (-12 characters).
- **Ids** (`prompt-builder`, ADDED): all eight version tables move, `generate` 91 to 98 and chat 89 to 96, after `count-unique-wording`'s 87 to 90 / 85 to 88. Old ids stay in `PromptId`.
- **Size bounds** (`prompt-builder`, ADDED): `generate` and its kin +138 characters; the chat kinds +126 with no question allowed and -6 with one (the chat room cut below). The bounds move from 78 % to 80 % and from 81 % to 82 % of the length before `prompt-diet` (the longest are 79.06 % and 80.59 %).
- **Chat room cut** (amendment, owner decision of 2026-11-25): with the line, `chat-join-replace-selected` was 20 403 characters (spare 4 097) against the room of `group-by-identifier` (at most 20 300, at least 4 200 to spare). Two chat lines that exist only where a question is allowed lose words another rule already says (-132): now 20 271 and 4 229. Generate is not touched. `promptLimits` unchanged.
- **Measurement**: Groq (free) before and after, with a count of keys in model-written text; Anthropic (billed, approved by the owner): Haiku, Sonnet and Opus 5.5 on the same 15 cases, cap 75 USD, stop at 72.

Not changed: the schema block (the model still gets keys only; no column label is added to the catalog or the prompt), the table selection prompt (`select@3`), the validator, stored dashboards (titles and labels written before stay as they are; nothing is rewritten).

## Impact

- Specs: `model-prompt`, `prompt-builder`.
- Code: `packages/model/src/prompt.ts` (one line in `sharedRules`, one phrase in `chatSystemMessage`, eight version tables, comments), `packages/model/src/types.ts` (`PromptId`); the tests that pin a line, a length, a bound, a hash or an id; `docs/model.md`, `CHANGELOG.md`.
- Order: after `count-unique-wording` is implemented (it takes the ids before these). Archive after it. Independent of `readable-names-ui`.
