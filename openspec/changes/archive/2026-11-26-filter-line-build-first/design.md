## Context

- The source is the RCA of the third full run: `main` 548d21cf, `generate@109`, compared with runs 1 (`@97`, d80d42f4) and 2 (`@101`, a63cdccc). The generate system messages of the three runs, rebuilt from each run's dist with the inputs of this case, differ in three lines only:
  - the key list (`full-run2-prompt-fixes` P1);
  - the assumptions line (P2);
  - the filter-only line ("with no question", `full-run-prompt-fixes`).
- Sonnet's default on this request is to ask. Run 1 asked 5/5. In run 2, 5 of 10 first attempts were `multiple_json`: a dashboard, "Wait — … Correct reply:", then a question.
- `hd-filter-by-ticket-number` has the same shape and passes 10/10. Its KpiCard has work to do (`ticket_no` `"duplicates": 20`, count_distinct with an assumption). The crm KpiCard is a plain count, so the Filter is the only part with something to decide.
- The case is fair. "Show the number of leads and a filter for the lead name." asks for a measure and a filter. The spec ("The prompt says when not to build a Filter") says to build it. `leads.name` is `"distinct": 51`, and the Filter line says that above 50 means more.
- Lengths were measured offline on 548d21cf with the inputs of `prompt-texts.test.ts`, and the room with the scripted provider of `prompt-room.test.ts`. The new phrases were put in a throwaway copy for the measurement.

## A/B (owner-approved, billed, 25 November)

Throwaway copies of 548d21cf, with only `prompt.ts` edited. Sonnet 5.5, static, `--repeat 10`, `GENERATE_ATTEMPTS=1`, `--debug-raw`. Cost is from the report tokens (2 / 10 / 0.10 USD per million input / output / cache read).

| Variant | `crm-filter-by-lead-name` | `crm-lead-name-filter-only` | `hd-filter-by-ticket-number` | `multiple_json` | USD |
| --- | --- | --- | --- | --- | --- |
| `@109` (run 3, targeted) | 0/10 | 10/10 | 10/10 | 0 | 0.080 |
| A: F3 | 1/10 (9 questions) | 10/10 | 10/10 | 0 | 0.085 |
| B: F1 | 10/10 (1 first attempt invalid, then passed) | 10/10 | 10/10 | 0 | 0.110 |
| **C: F1 + F3** | **10/10, every first attempt valid** | **10/10** | **10/10** | **0** | **0.098** |
| D: F1 + F2 + F3 | 9/10 (1 question) | 10/10 | 10/10 | 0 | 0.096 |

- F2 was ` A Filter that the Filter rule leaves out is no reason to ask: build the rest.`, appended to the clarification line (+78).
- **Confirmation of C**: static, `--repeat 5`, 145/145, 0.652 USD. It covered:
  - the 12 `filters` cases;
  - the 18 cases whose status check is a clarification (`ambiguous`, `unanswerable`, `chat-clarify-vague`, `chat-average-value-asks`, and the `erp`, `enterprise` and AdventureWorks question cases).

  That is 29 cases with `crm-lead-name-filter-only` in both sets. Every case was 5/5 with no `multiple_json`.
- Cost of the A/B and the confirmation: 1.041 USD. Running total: 94.598.

## Decisions

1. **The build branch goes first (F1).**
   - Sonnet copies the first full template it reads. Putting the measure-and-filter case first, with "is built with no question", makes building the template.
   - "Leaving that Filter out needs no choice from the user" answers the consent reading of the clarification line where it arises.
   - The example ("loans and a filter by book title" is a KpiCard of loans) is from another domain. It matches the book-title example of the Filter line and names no seed word.
   - No clause of the old line is cut. "such a filter" points back to the first sentence.
2. **P2 names the rule, not the request (F3).**
   - "A Filter left out by the Filter rule below" keeps the item in the checklist, and that is what fixed the missing assumption in run 2.
   - It drops "asked for", which framed the missing Filter as a broken promise.
   - The Filter line follows the assumptions line in every kind, so "below" holds everywhere.
3. **F2 is left out.** It added no pass in the A/B, and D had one question that C did not.
4. **Move the `generate` bound, cut no text.** `generate` and its kin with a question allowed grow by 134 and pass 80 %. The owner's rule is that existing prompt text is never cut for room, so the bound becomes 82 %, the same as the chat kinds. The longest is 80.76 %. The margins are 145 characters on `generate` plain (9 484 of 9 629), 160 on `edit` plain (9 467 of 9 627), and 100 on scoped `chat` plain (12 081 of 12 181). The room bounds hold.
5. **All eight tables move.** F3 is in the shared rules, so every message changes, with 2 earlier clarifications too.

## Decided by the owner (2026-11-26)

- The change is approved with the size bound of `generate`, `repair`, `edit` and `edit-repair` at most 82 %, the same as the chat kinds, not the 81 % first proposed.
- F2 stays out.
- Haiku is checked first in the full run (design "Measurement" step 2); it was not in the A/B.

## Measurement

Budget: 94.598 USD spent, cap 105, stop at 102. Check the running total before each step and each model.

1. **Targeted, billed, static**, after the implementer's pull request is on `main`: Sonnet, `--repeat 10`, on `crm-filter-by-lead-name`, `crm-lead-name-filter-only` and `hd-filter-by-ticket-number`, with `GENERATE_ATTEMPTS=1` and `--debug-raw`. About 0.1 USD.
2. **Full, billed, after step 1**: Haiku then Sonnet, the simple, new (`erp`, `enterprise`) and AdventureWorks tiers, `--repeat 5`, execute, `--debug-raw`, `GENERATE_ATTEMPTS=1`. About 6 USD, from the token sums of the third full run.

Acceptance:
- Step 1 matches the A/B: at least 9/10 on the case and 10/10 on both guards.
- In the full run, every case that expects a question still asks.
- Every failed run gets a root cause. A miss caused by the new text gets a wording fix (new ids) and a targeted rerun within the budget.

## Risks

- **"Is built with no question" might reach a filter-only request.** The guard `crm-lead-name-filter-only` was 10/10 in the A/B and 5/5 in the confirmation; the full run measures it again.
- **Haiku was not in the A/B.** The full run measures Haiku on the new text.
- **"Below" in F3 reads in order.** If a later change moves the Filter line above the assumptions line, the phrase has to change with it.
- **The bound margins are 145 characters (`generate`) and 100 (chat).** A text change larger than that has to move them again.
