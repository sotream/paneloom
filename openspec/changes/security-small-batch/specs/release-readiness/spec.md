## ADDED Requirements

### Requirement: The audit backlog is written down

`docs/release-checklist.md` SHALL have a section "Backlog from the security audit" with a table of the findings that are known and not fixed, each with its id, a one-line description without steps to exploit it, the state `open: later` and where it is: L6 (the repair prompt rebuild cost) and L12 (no pagination on the dashboard, version and token lists).

#### Scenario: Backlog rows

- **WHEN** the section is read
- **THEN** it has rows for L6 and L12 with the state `open: later`
