# data-note Specification

## Purpose
TBD - created by archiving change add-bar-chart-data-table-note. Update Purpose after archive.

## Requirements

### Requirement: DataNote

`DataNote` SHALL show one line of summary text in `text-subtle` and at most one action. The summary SHALL truncate to one line. The action SHALL be a `ghost` `Button` of size `s` with a leading `chevron-down` icon (`ChevronDownIcon`, also for the label that turns the view back, such as "Show fewer"), right-aligned, and SHALL be absent when there is nothing more to show. The note SHALL have no top border and SHALL be 28 px high.

#### Scenario: A summary with an action

- **WHEN** the summary is "Top 7 of 16 countries; the rest summed as Other" and the action is "Show all"
- **THEN** the note shows the summary on the left and the action on the right, and a click on the action calls the handler

#### Scenario: Nothing more to show

- **WHEN** no action is given
- **THEN** only the summary is shown

#### Scenario: A long summary

- **WHEN** the summary is wider than the space beside the action
- **THEN** it is cut on one line with an ellipsis and the action stays visible

#### Scenario: The action has a chevron

- **WHEN** a note has the action "Show all"
- **THEN** the action is a ghost `s` Button whose children are `ChevronDownIcon` and "Show all"
