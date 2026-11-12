## ADDED Requirements

### Requirement: Copy for AI lists Choices with their source, without names

The section of the text built for another AI tool that was "Assumptions:" SHALL be "Choices:" and SHALL list the widget's choice rows (stored assumptions, direction lines, pinned Title and Sort rows, in that order) as `- <text> (AI)` or `- <text> (set by a person)`, by the source of the row, and SHALL NOT contain any name or label of an actor. The section SHALL appear when there is any row. The rest of the text SHALL be unchanged.

#### Scenario: A mixed widget

- **WHEN** a KPI card with the assumption "Counts leads.", a pinned direction "Lower is better" and a pinned title "Won leads" is copied
- **THEN** the section is "Choices:", "- Counts leads. (AI)", "- Lower is better (set by a person)", "- Title: Won leads (set by a person)"

#### Scenario: No names

- **WHEN** a person named Ana pinned the title
- **THEN** the copied text does not contain "Ana"
