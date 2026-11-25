## Why

The third full billed run (25 November, `main` 548d21cf, prompt `generate@109`) brought Sonnet 5.5 back to 0/5 on `crm-filter-by-lead-name`, and the targeted rerun gave 0/10. Every answer was a question, for example "The lead name has more than 50 values, so a filter on it is not possible. Do you want the lead count in another way?". The guards `crm-lead-name-filter-only` (must ask) and `hd-filter-by-ticket-number` stayed at 10/10.

The case has swung each time the text near the filter-only line moved: 0/5 at `@97`, about 7/10 at `@101` (after "with no question"), and 0/15 at `@109` (after `full-run2-prompt-fixes` P2). In run 2, 5 of 10 first answers held a dashboard and then "Wait — … Correct reply:" with a question, so "with no question" had only just tipped the balance. Two wordings push Sonnet to ask:

- **The filter-only line gives the ask branch first.** It reads as a full template ("reply with one clarification that says the column has more than 50 values and offers asking for one value in a chat message"). The build branch comes second and is shorter. Sonnet copies the template, and its options include "Ask for one lead name in chat".
- **P2 frames the missing Filter as an unmet request.** "A Filter asked for but not built" names the Filter as something the person asked for and did not get. Read with the clarification line's "If the answer cannot be given without a choice from the user", leaving it out becomes a question of consent. Every run-3 answer asks exactly that.

An A/B on four variants (Sonnet 5.5, static, `--repeat 10`, owner-approved, 0.389 USD) chose variant C: the build branch first plus a reworded P2. C gave 10/10 on the case and 10/10 on both guards, with every first attempt valid. The confirmation run was 145/145: every `filters` case and every case that expects a question, `--repeat 5`, 0.652 USD. The results are in `design.md`.

## What Changes

- **F1, the build branch first** (`model-prompt`, MODIFIED "The prompt says when not to build a Filter"; `generate`, `repair`, `edit`, `edit-repair`, question allowed). The line becomes, word for word:

  `- A request for a measure or a widget and also a filter on a column with more than 50 distinct values is built with no question: no Filter (follow the Filter rule above), and an assumption says the column has more than 50 values; leaving that Filter out needs no choice from the user ("loans and a filter by book title" is a KpiCard of loans). When the request asks for nothing but such a filter (no measure and no other widget), reply with one clarification that says the column has more than 50 values and offers asking for one value in a chat message, such as "show only Dune".`

  It was 456 characters and is now 580 (+124). Every clause of the old line is kept. The chat filter-only line is not touched.
- **F3, the reworded P2** (`model-prompt`, MODIFIED "The assumptions checklist names a Filter that is not built"; every kind): `what is excluded, a Filter asked for but not built; no number` becomes `what is excluded, a Filter left out by the Filter rule below; no number` (+10).
- **Ids** (`prompt-builder`, ADDED): F3 is in every message, so all eight tables move: `generate` 111 to 118, chat 109 to 116. That is 48 new `PromptId`s.
- **Lengths, bounds and room** (`prompt-builder`, ADDED):
  - **The `generate` bound moves from at most 80 % to at most 82 %, the same as chat** (decided by the owner, 2026-11-26). This follows the owner's rule that no text is cut for room. The least margin is 145 characters (`generate` plain, 9 484 of 9 629). With a question allowed, `generate` plain is now 80.76 % (9 484), and `edit` plain, relations and checks are 80.26–80.63 %. The chat bound of 82 % holds: the longest is 81.33 %, scoped `chat` plain at 12 081.
  - **The room bounds hold unchanged** (at most 20 500, at least 4 000). The `shop` chat cases are 20 381 / 20 251 / 20 251, and the least spare is 4 119.
  - `promptLimits` stays 24 500.
- Not in this change: F2 (a carve-out in the clarification line). In the A/B it added nothing, and D got one clarification back.
- **Measurement**, billed and approved by the owner:
  - after the implementer's pull request is on `main`, a targeted rerun of the A/B set (about 0.1 USD);
  - then the full Haiku and Sonnet run, all tiers including AdventureWorks, `--repeat 5`, execute (about 6 USD).
  - Budget: 94.598 USD spent, cap 105, stop at 102.

## Impact

- Specs: `model-prompt`, `prompt-builder`.
- Code:
  - `packages/model/src/prompt.ts`: the generate filter-only line, the assumptions line, the eight version tables and the comment;
  - `packages/model/src/types.ts` (`PromptId`);
  - the tests that pin a line, length, hash, id or bound;
  - `docs/model.md`, `CHANGELOG.md`.
- Unchanged:
  - `select.ts` (`select@3`), the catalog text, the validator, the parser, `promptLimits`;
  - the chat filter-only line, the Filter line, the clarification line, the room bounds.
- Order:
  - Build after `full-run2-prompt-fixes`, which is on `main`.
  - Archive after `full-run-prompt-fixes` and `full-run2-prompt-fixes`. Their texts of "The prompt says when not to build a Filter" (MODIFIED in `full-run-prompt-fixes`) and "The assumptions checklist names a Filter that is not built" (ADDED in `full-run2-prompt-fixes`) are what this change modifies.
