## Why

The fourth full billed run (25 November, `main` c845b939, prompt `generate@117`) dropped Haiku 5.5 to 0/5 on `crm-won-amount-per-customer`. It had been 4/5 at `@109`, and 28/35 across the seven earlier runs. Every answer built a DataTable of won leads grouped by id and name, with the name labelled "Customer". The assumptions said so outright: "A customer is a lead whose stage is won; the schema has no separate customer table." The clarification line "Also ask when the request is per or about a kind of thing that no table of the schema records" forbids exactly this ("Never let … the rows with one status, or a name column stand in for that thing").

The `generate` messages of runs 3 and 4 differ in two lines only. The cause is the filter-only line of `filter-line-build-first` (F1). It is the last line of the ask block. It now opens with a general subject and a verdict, "A request for a measure or a widget … is built with no question". It also says "needs no choice from the user", which echoes the trigger of the clarification line ("cannot be given without a choice from the user"). Haiku reads the opening as a rule for any request for a measure and lets it override the stand-in line above. The other ask cases did not move (every one 5/5 in run 4); this is the only one where a status and a name column can stand in for the missing thing. Sonnet was 5/5 in both runs. The F1 A/B had been Sonnet only.

The case is fair: the `crm` schema has only `leads`, and its rule guard (quote "no table of the schema records", absent word "customer") holds.

An A/B (owner-approved, billed, 25 November) on Haiku, static, `--repeat 10`, chose variant V3, which scopes the line to the left-out Filter: the target case went from 5/10 to 9/10, and every guard stayed 10/10. On Sonnet, V3 gave 10/10 on the target case and the three filter cases. The results are in `design.md`.

## What Changes

- **S1, the generate line scoped to the Filter** (`model-prompt`, MODIFIED "The prompt says when not to build a Filter"; `generate`, `repair`, `edit`, `edit-repair`, question allowed). Word for word, old:

  `- A request for a measure or a widget and also a filter on a column with more than 50 distinct values is built with no question: no Filter (follow the Filter rule above), and an assumption says the column has more than 50 values; leaving that Filter out needs no choice from the user ("loans and a filter by book title" is a KpiCard of loans). When the request asks for nothing but such a filter (no measure and no other widget), reply with one clarification that says the column has more than 50 values and offers asking for one value in a chat message, such as "show only Dune".`

  New:

  `- A filter on a column with more than 50 distinct values, asked for with a measure or a widget, gets no question of its own: build the rest with no Filter (follow the Filter rule above), and an assumption says the column has more than 50 values; leaving that Filter out needs no choice from the user ("loans and a filter by book title" is a KpiCard of loans), and every other reason to ask above still holds. When the request asks for nothing but such a filter (no measure and no other widget), reply with one clarification that says the column has more than 50 values and offers asking for one value in a chat message, such as "show only Dune".`

  It was 580 characters and is now 645 (+65). The build branch stays first, and no clause is cut. "Is built with no question" becomes "gets no question of its own: build the rest", with the filter as the subject. ", and every other reason to ask above still holds" is added after the example. The chat filter-only line and the assumptions line are not touched.
- **Ids** (`prompt-builder`, ADDED): only the four `generate` kinds of the four question-allowed tables move, to `generate` 119 to 122. The chat numbers and the four tables with no question allowed stay. That is 16 new `PromptId`s.
- **Lengths, bounds and room** (`prompt-builder`, ADDED):
  - Every bound stays at most 82 %, and no text is cut.
  - The least margin is now 80 characters: `generate` plain, 9 549 of 9 629, 81.32 %. `edit` plain has 95 to spare (9 532 of 9 627). Scoped `chat` keeps its 100.
  - The room bounds hold unchanged (20 381 / 20 251 / 20 251, least spare 4 119), measured offline on a copy with the new line.
- **Measurement**, billed, for the owner to approve: the full Haiku and Sonnet run, all tiers including AdventureWorks, `--repeat 5`, execute, about 5.2 USD (the token sums of run 4: 5.197 USD).

## Impact

- Specs: `model-prompt`, `prompt-builder`.
- Code:
  - `packages/model/src/prompt.ts`: the generate filter-only line, the four question-allowed tables (the `generate` kinds only) and the comment;
  - `packages/model/src/types.ts` (`PromptId`);
  - the tests that pin the line, a length, a hash or a moved id;
  - `docs/model.md`, `CHANGELOG.md`.
- Unchanged:
  - `select.ts` (`select@3`), the catalog text, the validator, the parser, `promptLimits`;
  - the chat filter-only line, the assumptions line, the Filter line, the clarification and ASK lines, the bounds, the room bounds.
- Order:
  - Build after `filter-line-build-first`, which is on `main`.
  - Archive after `filter-line-build-first` (and so after `full-run-prompt-fixes` and `full-run2-prompt-fixes`). The MODIFIED text here is the newest one, from `filter-line-build-first`.
