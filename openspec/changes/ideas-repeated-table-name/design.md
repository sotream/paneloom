## Context

`suggestPrompts(schema, { all: true })` walks the tables and keeps one idea per text (case-insensitive).

## Goals / Non-Goals

**Goals:** keep repeated ideas and make them tell apart.

**Non-Goals:** no smaller limit, no change to the start-screen cards or the default answer.

## Decisions

### Designer: repeated ideas ([#1228](https://github.com/sotream/paneloom/issues/1228), #1194 question 5)

**Decision:** When two tables give the same idea text, keep both rows and add the table name to each: "Total amount, orders" and "Total amount, refunds". Ideas with a unique text stay as they are. The safety limit of 500 stays, no smaller cap.

**Why:** Dropping the second row hides something the person can build, with no sign that it is missing. The remaining "Total amount" also does not say which table the number comes from.

**Rejected:** Dropping the repeat (silent loss). Adding the table name to every idea (noise when there is nothing to tell apart). A cap of 100 with a hint (typing after "/" already narrows the list).

### Engineering

- The table name is its whole readable name, in the lower-case form used inside a sentence, not the last word: `shop_orders` and `web_orders` must stay different. The raw name is never shown.
- If two tables have the same readable name, their equal ideas stay one (the first), as today. The person could not tell them apart anyway.
- A repeat inside one table stays one idea.
- The suffix is decided over the listed ideas (the first 500).
- The start-screen card keeps the short text, while the same idea in the menu carries the table name. Her decision is about the menu; the cards show one idea per type.
