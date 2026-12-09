## MODIFIED Requirements

### Requirement: The history text of an AI refine

An entry made by an AI edit SHALL read `Refined: "<request>"`, where `<request>` is what the person typed: when the request was made with "Change" on a Choices row (the Edit tab’s AI field was prefilled with `Change this: "<sentence>". Instead: `), the prefilled part is left out and only the text the person added is shown (`Refined: "show without cancelled and returned"`), in the widget’s History list and in Version history alike (the designer’s #921). The stored request and what the AI receives are unchanged, and a request that does not start with that prefix is shown whole; the generation entry SHALL keep `Created from "<request>"`. A Sort by change SHALL read `Set "<name>, <direction text>"` or `Set "Natural order"`, and the Choices row `Sort: <name>, <direction text>` or `Sort: Natural order`.

#### Scenario: The pair

- **WHEN** a widget was generated and then refined
- **THEN** the history shows `Refined: "<request>"` above `Created from "<request>"`

#### Scenario: A request made with Change

- **WHEN** an editor presses "Change" on a choice, types "show without cancelled and returned" after the prefilled `Change this: "<sentence>". Instead: ` and sends it
- **THEN** the widget’s History and Version history show `Refined: "show without cancelled and returned"`, with no `Change this:` and no sentence in it
