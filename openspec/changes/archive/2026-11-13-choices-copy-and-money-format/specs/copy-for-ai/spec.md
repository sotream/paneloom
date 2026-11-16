## ADDED Requirements

### Requirement: Copy for AI groups the choices by source

The section of the text built for another AI tool that was "Choices:" SHALL be replaced by up to two groups, in this order and with exactly these headings: "Set by the user (keep):" and "AI assumptions (check):". Each group SHALL list its rows as `- <text>`, the rows being those of `choiceRows` (the stored assumptions, the direction lines, and the pinned Title and Sort rows): a row of a pinned path SHALL be in the first group and every other row in the second, each in the order of `choiceRows`. A group with no rows SHALL be left out with its heading, there SHALL be no section when there are no rows, there SHALL be no suffix such as "(AI)" and no name of any person, and the period row SHALL NOT be in it. The rest of the text SHALL be unchanged.

#### Scenario: Both groups

- **WHEN** a KPI card with the assumption "A lead counts in the month it was created" and a pinned direction "Higher is better" is copied
- **THEN** the section reads "Set by the user (keep):", "- Higher is better", "AI assumptions (check):", "- A lead counts in the month it was created"

#### Scenario: One group

- **WHEN** the widget has only AI rows, or only pinned ones
- **THEN** only that group is printed

#### Scenario: Nothing to say

- **WHEN** a widget has no rows
- **THEN** the text has neither heading

#### Scenario: No names

- **WHEN** a person named Ana pinned the title
- **THEN** the copied text does not contain "Ana"
