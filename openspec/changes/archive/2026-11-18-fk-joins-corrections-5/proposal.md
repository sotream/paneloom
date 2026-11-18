## Why

The billed run of the 15 join cases of `fk-joins` passed 65 of 75 runs (86.7%). Two cases were below 3 of 5, and a diagnostic with the raw answers found one cause each. A merged change cannot be edited, so the corrections are here.

1. **A flaw of the case, not of the model: `shop-eu-revenue-filter` (0 of 5).** "EU" lives in `regions.name`. A column named `name` matches the personal-data pattern, so the introspection gives it no category values and the model could not know that "EU" exists (it asked, or filtered on `country = 'Germany'`). Found by measurement. The seed names the column `market`, a word the pattern does not catch.
2. **A gap in the prompt: `shop-segment-category-matrix` (2 of 5).** The case needs the chains `order_items` to `orders` to `customers` and `order_items` to `products` to `categories`. The compiler supports chains (`query-joins`, "A chain in any order"), but the join rules never say that a join may reach a table through one that is already joined, and the model answered that the tables "cannot be joined in one query" and split the question into two widgets.

## What Changes

- `eval-harness`, "The shop seed, with foreign keys": `regions (id, market, country)`, a rule that a column whose values the model must know is not named by a word of the personal-data pattern, and `regions.market` is neither hidden nor without values. "Fifteen join cases with scripted answers": cases 1 and 10 check `market`. No expected number changes; the rename moves no row.
- `model-prompt`, "The prompt teaches joins only where there are relations": one more line in the shared join rules, the chain rule, with its own example from another domain (a library: loans by book genre, through `copies` to `books`).
- `prompt-builder`, "Prompt versions for sources with relations": the join versions become `{ generate: 8, repair: 8, edit: 8, "edit-repair": 8, chat: 6, "chat-repair": 6 }`. The prompts of a source with no relation (`generate@6`, `chat@4` and the others) stay byte for byte as they are, pinned by the hash test.
- The `eval-gate` check fails on the pull request of this change, as it does for every prompt change that has no before and after reports. The lead runs the 15 cases once after it merges.

## Capabilities

### Modified Capabilities

- `eval-harness`, `model-prompt` and `prompt-builder` (added by `fk-joins`, not yet archived): the requirements above.
