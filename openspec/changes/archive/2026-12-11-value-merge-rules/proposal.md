## Why

Part 1 (`value-variants`, merged) finds spellings of one value, such as `Kyiv`, `kyiv`, `KYIV` and `"Kyiv "`, and keeps them server-side. Nothing lets a person act on them: a chart by city still shows several bars for one city, and on 11 December the chat even claimed to have merged them while the SQL had no `CASE`. This change is parts 2 and 3 of the plan of December 2026: a person confirms a merge in the chat (part 2) or writes it by hand, as in “treat Kiev and Київ as Kyiv” (part 3), as one rule type, and the queries apply it. Source: the designer's prototype and answers, [#1017](https://github.com/sotream/paneloom/issues/1017) and [#1018](https://github.com/sotream/paneloom/issues/1018).

## What Changes

- **Value rules** (`value-rules`, new): a rule (table, column, name, the exact raw spellings) stored with the source; routes to read, rename and remove; every change in Activity (kind `settings`); an inactive rule when its column is gone; the rule survives Replace file.
- **The compiler** (`query-compiler`, ADDED): a rule becomes a `CASE` over the exact raw values (parameters, PostgreSQL `= ANY`, MySQL by binary), wherever the query reads the column as a value; so widgets, filters, exports and Show query all agree.
- **Findings and picks in the chat** (`value-merge-chat`, new): code makes a `propose_merge` message after a turn; cards for 1 to 3 groups, compact cards for 4 to 20, a summary for more; `Merge`, `Edit name`, `Keep separate`, `Merge all N`, `Review each`, `Review top 5`, `Merge the rest`, `Add to “<name>”`; the pick is applied by code, stores a dashboard version of reason `merge` (Version N and Undo), and the answer is composed from what was stored. Part 3: a sentence of a narrow grammar is parsed in code into the same one-group card. A request that creates no rule gets a fixed “not supported yet” text, never the model's claim.
- **Chat panel** (`chat-panel`): MODIFIED “A removal proposal” (the button moves right); ADDED the finding cards and their buttons, and 16 px above the composer divider.
- **Choices** (`widget-inspector`, MODIFIED “The Query tab lists Choices”): one rule line per column with `Undo`, and `Show`, `Change` for several groups, before the model's assumptions; the model's old line is kept below as it is (design 4).
- **Widget marker** (`merged-value-marker`, new): an (i) button after a merged value, and a popover that the widget does not clip; `icon-catalogue` gets `InfoIcon`.
- **Source page** (`source-screens`): MODIFIED “Data overview” (a value with an invisible difference is quoted in monospace in Sample values); ADDED “The Value rules list”.
- **Part 1 follow-ups** (`value-variants`, MODIFIED): a tie in the suggested name prefers a trimmed, single-spaced value (#1018, 1), `variants.rows` for the share, and a stored rule is not a stored variant.
- **Versions** (`dashboards-api`, MODIFIED “Versions and revert”): reason `merge`; Undo of it deletes the rules it made.

## Non-goals

- Part 4 (AI synonyms) and part 5 (rules written as a free-form language). `Kiev` and `Київ` are merged only by hand.
- Any prompt change. If one is found to be needed, it is task group 4 and needs the owner's OK and a full eval run; the design below does not need one.
- Copy for AI does not list rules; a rule that changes a widget's SQL shows there through the SQL.
- A new screen.

## Impact

New table `value_rules`; `dashboard_messages.outcome` and `dashboard_versions.reason` allow the new values (one migration, an upgrade fixture). A backend route `POST /api/v1/dashboards/:id/chat/finding`, `GET|PATCH|DELETE` of value rules; `Schema.valueRules` for the compiler; design-system `FindingCard`, `MergedMarker`, `Popover`, `InfoIcon`.
