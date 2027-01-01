## Context

The model returns `{ question, options: string[] }`. The parser refuses any other key. Code never learns what an option would filter, and the chat posts the picked text as the next message.

## Decisions

### Designer decision (https://github.com/sotream/paneloom/issues/1305)

**Decision: the answer buttons**
- When the answers to a question cover different rows, each one says what it covers, on a second line:
  - "Only amounts without VAT" / "2,096 of 3,044 rows, Jan–Aug"
  - "Only amounts with VAT" / "948 of 3,044 rows, Sep–Dec"
  - "Add them as stored" / "All 3,044 rows, mixed"
- This is a new component, `ChatOption`. If one option of a question has the second line, all have it. Other questions keep Button s secondary.
- The options are stacked, full width of the chat, 8 px between. The text wraps and is never cut.
- A pick posts the first line as the person's message.

**Why**
- 14.6M reads as the sales of the whole year. The full net total for this data is 20.7M.
- The person has to see what is left out before the click, and anyone who opens the dashboard later has to see it on the widget.
- The same gap has appeared twice: returns left out on 27 Dec (#1259), and now four months of sales. A rule in the prompt did not stop it.

**Rejected**
- A note only for VAT: the next filter would be silent again.
- Only a line in Choices: it is already there and does not say how much is missing.
- Converting the amounts: the file has no tax rate.

**Question to Engineer**
- The model writes the options. Can it return the filter of each option, so that code can count the rows before the buttons are shown?

The first decision of the issue, the note on the widget, is in `unasked-filter-notes`.

Figma, file PTD-Components: `ChatOption` 1137:23906, screens 1137:23946 and 1137:24025 (dark). All three were opened for this change.

### Answer to the question

Yes. The model already writes filters for every widget in a closed format that code checks against the schema. It can write the same kind of filter for each option. Code checks it, counts, and only then shows the question. The model writes no number.

### The shape

A third key beside the options: `"rows": { "table", "filters": [[…], […], []] }`. The options stay strings, so every reader of a question works as before. One table for all options makes the totals comparable. Alternative: an object per option. Rejected: it changes the type of `options` for the API, the stored messages and the evals.

Only the chat reads it. `generate` and the point edit have no buttons in the app.

### Failure cases

| Case | Result |
| --- | --- |
| The model leaves `rows` out | Plain buttons. Code cannot tell that it should have been there. The note on the widget still says what is missing |
| The filter names a wrong column, or the shape is wrong | Plain buttons, no repair: a second model call would cost the person more time than the line is worth |
| The filter does not match the text ("without VAT" with the filter for VAT) | A wrong count. Code cannot see it. The eval check measures how often |
| The value does not exist (category values are not sent to the model) | "0 of 3,044 rows": true for that filter, and a warning before the click |
| After the pick the model builds another filter than it promised | The widget's own note has the real count |
| The options use different tables | Plain buttons: the totals would not be comparable |
| The source is slow | Plain buttons after at most 2.5 s, the limit the row findings use |
| The file is replaced while the question is open | The counts are of the time the question was asked |
| The longer JSON breaks (small models miscount brackets) | The usual repair call. The eval run must show no more repairs than before |

### "mixed"

The word is in the design for "Add them as stored". Code cannot know that rows are of two kinds, but an option with no filter, next to options that split the rows, holds the rows of the others together. So that option gets the word.

### Dates

The question has no widget, so there is no date column to take. Code uses the table's date column only when there is exactly one. Asking the model for it would be one more thing to get wrong.

### Eval cost

Every prompt text change needs a billed run. Measured from `docs/eval-runs` at the rates used there (USD per million input, output and cache-read tokens: Haiku 0.10 / 0.50 / 0.01, Sonnet 2 / 10 / 0.10):

| Run | Runs | USD |
| --- | --- | --- |
| Screen: 19 chat cases and about 3 new ones, 5 repeats, Haiku and Sonnet | 220 | about 1 |
| Full: 139 cases and the new ones, 5 repeats, Haiku and Sonnet (`chat-on-large-dashboards` 6.05, `keep-money-and-mixed-bases` 5.98) | about 1,420 | about 6.2 |
| One re-run of dropped cases, or a second wording on the screen | up to 220 | up to 1 |

Ask for a cap of 9 USD. Only the chat prompts change, so the screen alone measures the change; the full run is the standing rule of the project for prompt text. Nothing is run without the owner.

## Risks

- One more line in the chat prompt leaves less room for the schema on big sources. The bound moves, the wording is not cut.
- The question appears up to 2.5 s later.
