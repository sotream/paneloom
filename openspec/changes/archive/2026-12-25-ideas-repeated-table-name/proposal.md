## Why

When two tables give the same idea text, the ideas menu shows the first one and drops the rest. The person cannot see that there was more to build, or which table the number comes from. The designer asked for this change in [#1228](https://github.com/sotream/paneloom/issues/1228) (question 5 of #1194).

## What Changes

- In the ideas menu, ideas with the same text from different tables are all kept, and each gets its table's name: "Total amount, orders", "Total amount, refunds".
- Ideas with a unique text do not change. The limit of 500 ideas stays.
- The start-screen cards and the other default suggestions do not change.

## Capabilities

### New Capabilities

### Modified Capabilities

- `chat-panel`: the rules for repeated idea texts in the list of the ideas menu.

## Impact

`suggestPrompts` with `all` in `packages/model/src/suggestions.ts` and its tests. No change to the API shape, the frontend or the prompt; no billed run.
