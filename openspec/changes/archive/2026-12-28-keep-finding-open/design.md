## Context

Issue: https://github.com/sotream/paneloom/issues/1260. Buttons are limited by `latestFinding` in `chat/panel.tsx`; `findingAfterTurn` (`findings.ts`) does not repeat a fully pending finding; `chat.ts` replaces a merge reply with `MERGE_NOT_SUPPORTED`.

## Decisions

### Designer (https://github.com/sotream/paneloom/issues/1260)

**Decision**
- A finding keeps its buttons until every group is decided, wherever it is in the conversation.
- "Merge the channel spellings" (a merge request that names a column, or no column when one finding is pending) brings the pending finding back as the latest message, with its buttons. The older copy loses them.
- The fixed "I can’t merge values like that yet" text is used only when nothing is pending.
- A rule belongs to the source, so a merge changes every dashboard on it. When there are others, the card says so before the merge: "The numbers will also change in 1 other dashboard."
- In those dashboards a pending card for the same groups folds into one line: "Merged in another dashboard."

**Why**
- The person asked a question first and wanted to clean up later. That is a normal order of work.
- Until the merge, the chart shows two bars named "email" that look the same.

**Rejected**
- Repeating the finding after every turn: noise in the chat.
- Blocking the next message until the finding is decided: cleaning is an offer, not a condition.

### Engineering

- The server decides what is open. `GET .../chat` adds `open`, `others` and, per group, the state from the records, at read time. Nothing stored is rewritten, so no migration.
- The panel reads the history again after a response that carries a finding, instead of copying the supersede rule.
- A narrow grammar before the model keeps "merge these two widgets" with the model. The guard after the model covers other phrasings.
- "Bring back" reads the groups again rather than copying the stored card: counts are fresh, and it also works after Undo.
- Owner, 2026-12-28: a card of a merge by hand (`requested`) whose values one rule holds under a different name is not "merged". It stays pending and a pick renames and regroups, as before this change. The same name (compared as the pick compares names, `variantKey`) reads as merged.
- A group decided by a pick keeps its stored state, so Undo or Remove does not reopen old buttons; a written request offers it again.
- Pending answers to open questions (defaults): count only dashboards that read the column; ask when several columns are pending; a group kept elsewhere shows the usual "Kept “<column>” spellings separate." line; a group merged by another card of this dashboard shows the usual "Merged …" line.

## Risks

- The other-dashboards number tells an editor that dashboards they cannot open exist. It is a number only.
- Other changes (#1262, #1257, #1265) touch the same card and requirements; #1262 and #1265 also need the dashboard count. Merge this first and reuse its helper.
