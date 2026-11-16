## ADDED Requirements

### Requirement: Accessible header parts

`WidgetShell` SHALL render its title as a heading element, level 2 by default and level 2, 3 or 4 through `titleLevel`, with the classes and the look it has as a paragraph. It SHALL take `showQueryLabel` and `editLabel` and use them as the accessible names of the Show query and Edit buttons, keeping "Show query" and "Edit" when they are not given. It SHALL set `aria-expanded` on Show query from `queryOpen`, and with `queryDisabled` SHALL render Show query with the native `disabled` attribute instead of leaving it out; `hasQuery` false still leaves it out. The error state SHALL put its message in an element with `role="alert"`; no other state SHALL.

#### Scenario: Two widgets on a page

- **WHEN** two shells have the titles "Leads" and "Revenue" and the label props "Show query of Leads" and "Show query of Revenue"
- **THEN** the page has two buttons with those two names, and each title is a level 2 heading

#### Scenario: Expanded state

- **WHEN** `queryOpen` is true
- **THEN** Show query has `aria-expanded="true"`; with `queryOpen` false it has `"false"`; without the prop it has no `aria-expanded`

#### Scenario: Disabled before a result

- **WHEN** `hasQuery` and `queryDisabled` are true
- **THEN** a Show query button exists and is disabled; with `hasQuery` false there is none

#### Scenario: The error is announced

- **WHEN** the state is `error`
- **THEN** the message is inside an element with `role="alert"`, and a `ready` shell has no element with that role
