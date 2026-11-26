## Context

- The source is the RCA of the fourth full run: `main` c845b939, `generate@117`, against run 3 (548d21cf, `@109`).
- The `generate` system messages of this case, rebuilt from each run's dist with `schemaForCase` defaults (category values and data checks on), differ in two lines only:
  - the assumptions line (F3 of `filter-line-build-first`);
  - the filter-only line (F1).
- History of `crm-won-amount-per-customer` on Haiku 5.5: 3/5 `@70`, 4/5 `@78`, 5/5 `@53` and `@62`, 3/5 run 1, 4/5 runs 2 and 3, 0/5 run 4. That is 28/35 before run 4. With p = 0.8, P(0/5) ≈ 0.0003.
- In run 4 every answer built won leads per id and name, with the name as "Customer", and said so in an assumption. Output tokens rose from 2 196 to 5 336 for the five runs.
- No other Haiku ask case moved between runs 3 and 4. `erp-chat-add-work-orders` (4/5) asked "Per week by which work order date?". Its chat prompt changed only in F3, the question has nothing to do with a Filter, and it was 10/10 in the A/B control below. It is noise.
- The case is fair:
  - the schema has only `leads`, with no customer table or column;
  - the stand-in line names the exact failure ("the rows with one status, or a name column");
  - Sonnet 5.5 was 5/5 in runs 3 and 4.
- Lengths were measured offline on copies of c845b939 with only `prompt.ts` edited, with the inputs of the tester size tests. The room was measured with `tester-group-by-identifier-room.test.ts`, which passes unchanged on the V3 copy.

## A/B (owner-approved, billed, 25 November)

Throwaway copies of c845b939, with only `packages/model/src/prompt.ts` edited and the model package rebuilt. Static, `--repeat 10`, `GENERATE_ATTEMPTS=1`, `--debug-raw`. Cost is from the report tokens (Haiku 0.10 / 0.50 / 0.01, Sonnet 2 / 10 / 0.10 USD per million input / output / cache read).

The arms:

- V0: `@117` as it is (control).
- V1 (+49): `, and every other reason to ask above still holds` after the example.
- V2 (+16): the filter as subject: "A filter on a column with more than 50 distinct values, asked for with a measure or a widget, gets no question of its own: build the rest with no Filter …".
- V3 (+65): V1 and V2.
- V4 (−124): the line of `@109`, the filter-only case first, with F3 kept.

Haiku 5.5:

| Case | V0 | V1 | V2 | V3 | V4 |
| --- | --- | --- | --- | --- | --- |
| `crm-won-amount-per-customer` (ask) | 5/10 | 7/10 | 7/10 | **9/10** | 7/10 |
| `crm-filter-by-lead-name` (build) | 10/10 | 10/10 | 10/10 | 10/10 | 10/10 |
| `hd-filter-by-ticket-number` (build) | 10/10 | 10/10 | 10/10 | 10/10 | 10/10 |
| `crm-lead-name-filter-only` (ask) | 10/10 | 10/10 | 10/10 | 10/10 | 10/10 |
| `crm-customer-lifetime-value` (ask) | 10/10 | 10/10 | 10/10 | 10/10 | 10/10 |
| `infra-cost-per-host` (ask) | 10/10 | 10/10 | 10/10 | 10/10 | 10/10 |
| `erp-chat-add-work-orders` (chat) | 10/10 | – | – | – | – |
| USD | 0.029 | 0.017 | 0.017 | 0.017 | 0.017 |

- Every miss was the same DataTable of won leads as "customers".
- There was one invalid first attempt in all runs (V2, a miss of the target case).
- Sonnet 5.5 on V3: `crm-won-amount-per-customer` 10/10, `crm-filter-by-lead-name` 10/10, `crm-lead-name-filter-only` 10/10, `hd-filter-by-ticket-number` 10/10. Every first attempt was valid. 0.116 USD.
- Cost of the A/B and the Sonnet check: 0.214 USD. Running total: 99.795 + 0.214 = 100.009 USD.
- The case is noisy. The static control gave 5/10, where run 4 gave 0/5 (execute), so `@117` is 5/15 in all. V3 against V0 is 9/10 against 5/10 (Fisher one-sided p ≈ 0.07). Taken alone, that is not conclusive. Only V3 met the bar set before the A/B (target at least 8/10, every guard 10/10), and the full run measures it again.

## Decisions

1. **V3: scope the build verdict to the Filter (S1).**
   - The filter becomes the subject ("A filter … gets no question of its own: build the rest"). The verdict is then about the Filter, not about every request for a measure.
   - ", and every other reason to ask above still holds" closes the line. It tells the model that the line covers only a Filter that the Filter rule leaves out, and that the ask lines above (the stand-in line among them) still hold.
   - The build branch stays first, and so does "leaving that Filter out needs no choice from the user". Those are what fixed Sonnet on `crm-filter-by-lead-name` in `filter-line-build-first`, and they held at 10/10 on Sonnet and Haiku.
   - No clause is cut. "Is built with no question" is reworded, not removed: "gets no question of its own: build the rest".
2. **Not V4.** Going back to the filter-only case first gave 7/10, no better than V1 or V2. It would also undo the Sonnet fix that F1 was made for.
3. **Not V1 or V2 alone.** Each gave 7/10, below the bar. V3 is the smallest text that passed.
4. **No bound moves.** +65 fits the 145 to spare. The least margin is now 80 characters (`generate` plain).
5. **Only the `generate` kinds move.** The chat kinds do not hold the line, so their ids stay. A moved chat id would claim a change that is not there.

## Measurement

Budget: 100.009 USD spent, cap 115, stop at 112. Check the running total before each step and each model.

1. **Full, billed, after the implementer's pull request is on `main`**: Haiku then Sonnet, the simple, new (`erp`, `enterprise`) and AdventureWorks tiers, `--repeat 5`, execute, `--debug-raw`, `GENERATE_ATTEMPTS=1`. About 5.2 USD, from the token sums of run 4 (5.197 USD).

Acceptance:

- `crm-won-amount-per-customer` on Haiku at least 4/5, and on Sonnet 5/5.
- Every `filters` case and every case that expects a question at least as in run 4.
- Every failed run gets a root cause. A miss caused by the new text gets a wording fix (new ids) and a targeted rerun within the budget.

## Risks

- **"Every other reason to ask above still holds" might pull Sonnet back to asking on a measure-and-filter request.** It was 10/10 on Sonnet in the A/B; the full run measures it again.
- **The target case is noisy** (5/10 to 9/10 between arms). The full run at `--repeat 5` is a second sample, not proof.
- **The `generate` margin is 80 characters.** A text change larger than that has to move the bound again, which needs the owner.
