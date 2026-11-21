## ADDED Requirements

### Requirement: A tab can carry a count

A `TabItem` of `Tabs` SHALL take an optional `count` and `countLabel`. With `count` above 0 the tab SHALL draw a `CountBadge` `space-2` after its label, and the tab's accessible name SHALL be the label, a comma and `countLabel` when it is given. The tab's height, padding, indicator, roles, keys and activation SHALL not change; without a count the tab SHALL render as before.

#### Scenario: Reports with one

- **WHEN** `Tabs` has `{ id: "alerts", label: "Alerts" }` and `{ id: "reports", label: "Reports", count: 1, countLabel: "1 needs attention" }`
- **THEN** the Reports tab shows "Reports" and a badge "1", its name is "Reports, 1 needs attention", and the Alerts tab is as before
