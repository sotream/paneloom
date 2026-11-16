## ADDED Requirements

### Requirement: A frozen vocabulary of widget states

`@paneloom/catalog` SHALL export `widgetStates`, a frozen record with exactly the keys `ready`, `loading` and `error`, each with a one-line `meaning` and the list of shell props that state needs, and a `WidgetState` type. Every state SHALL need a `title`; `error` SHALL also need an `errorCode`, a short machine-readable code of lowercase letters, digits and underscores that the shell shows next to the message.

#### Scenario: The set is pinned

- **WHEN** the keys of `widgetStates` are read
- **THEN** they are `ready`, `loading`, `error` in that order, and the record and its entries are frozen

#### Scenario: Not part of the dashboard description

- **WHEN** the generated JSON Schema of the dashboard is compared with the previous version
- **THEN** it is unchanged and `DASHBOARD_VERSION` is still 1

### Requirement: The vocabulary is documented

`docs/catalog.md` SHALL describe the three states, say that the shell is a frame the renderer adds and that the model never emits it, and `docs/spec.md` section 7 SHALL point to it.

#### Scenario: Docs match the code

- **WHEN** the documented state names are compared with `widgetStates`
- **THEN** they are the same set
