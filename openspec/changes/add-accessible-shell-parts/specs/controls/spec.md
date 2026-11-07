## MODIFIED Requirements

### Requirement: ShowQuery

`ShowQuery` SHALL open the widget's query and source. With `label` true it SHALL render a ghost Button with the code icon and the text "Show query" (size `s` in a widget header, `m` next to Retry or Cancel in a widget body); with `label` false it SHALL render an IconButton with `aria-label` "Show query". It SHALL take `ariaLabel`, which replaces the accessible name in both forms (the visible text of the labelled form stays "Show query"), `expanded`, which sets `aria-expanded`, and `disabled`, which sets the native `disabled` attribute.

#### Scenario: A distinct name

- **WHEN** `ariaLabel` is "Show query of Leads" in the labelled form
- **THEN** the button's accessible name is "Show query of Leads" and its visible text is "Show query"

#### Scenario: Disabled and expanded

- **WHEN** `disabled` is true and `expanded` is false
- **THEN** the button is disabled and has `aria-expanded="false"`
