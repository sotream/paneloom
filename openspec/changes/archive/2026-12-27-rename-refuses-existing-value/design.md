## Context

`PATCH .../value-rules/:ruleId` (`packages/backend/src/api/value-rules.ts`) checks only length and characters. The compiler turns each rule into `CASE ... THEN name`, so two equal names, or a name equal to a raw value, are one group.

## Goals / Non-Goals

**Goals:** a rename never changes a number; a confirmed merge never makes a second rule of one name.
**Non-Goals:** merging from the Value rules page (`merge-values-on-rules-page`, #1265); the points of #1262; repairing existing duplicates.

## Decisions

### Designer ([#1257](https://github.com/sotream/paneloom/issues/1257))

**Decision**
- A name the column already has is refused, both as the name of another rule and as a raw value outside this rule. The comparison ignores case and spaces at the ends, as the search for spellings does.
- The field says: “email” is already a value here. Choose another name.
- The same check runs for `Edit name` on a finding card in the chat.
- A rule can always go back to one of its own spellings ("in_app").
- A merge the person asks for is not a rename and is not refused. "Treat Kiev and Київ as Kyiv" with an existing rule "Kyiv" adds the two values to that rule, after the card is confirmed. It does not make a second rule with the same name.
- The server makes the check, so the API gives the same answer. The field only shows it.
- Rules that already share a name are left as they are, and the Value rules list marks them: "Same name as another rule. Their rows are counted together."

**Why**
- A rename is a change of label. It must not change a number.
- Joining two channels can be right, but it is a merge: a separate decision with its own message, version and Undo. A rename has none of these.

**Rejected**
- A warning with "Merge anyway": it makes a merge out of a rename, with no version and no Undo.
- Showing two bars named "email": the number would be right, but nobody could tell the bars apart.

### Engineering

- "As the search for spellings does" is `variantKey` (NFKC, inner white-space runs, trim, lower case): slightly wider than "spaces at the ends".
- One pure function `nameTaken(name, { currentName, own, otherNames, raw })` in `value-rules.ts`, used by `PATCH` and by the pick.
- Raw values come from `adapter.readValues` (cap 1,000 distinct values, first 100,001 rows; a value only in later rows is not seen). Names of other rules are compared inside the write transaction under the source row lock.
- Fail closed (`source_unreachable`, `column_too_large`, `column_hidden`): an unchecked rename could merge. A hidden column is refused also so the answer cannot be used to probe its values.
- Join: the existing `add` path of the pick (append, move from other rules, Undo) is extracted and reused. The message detail's `added` becomes a list; `undoMerge` still reads the old single object.
- The duplicate mark uses exact equality: only exact labels group in the query, so the sentence stays true.

## Risks / Trade-offs

- [The card does not say that a rule of that name exists] → the answer says "Added ... to “Kyiv”" and has Undo.
- [MySQL case-insensitive collations group more than exact strings] → the check already ignores case.

## Open Questions

- Fail closed when values cannot be read (default: yes).
- "Treat Kiev and Київ as Kyiv" where "Kyiv" is a raw value with no rule: today those rows are counted with the new rule although the card does not list them (existing `value-merge-chat` scenario "Kiev and Київ"). Default: unchanged here.
