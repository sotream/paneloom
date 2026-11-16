## ADDED Requirements

### Requirement: Say how an ambiguous period was read

The generation prompt SHALL ask for `periodReading` when the request names a period that can be read in more than one way (a month with no year, "last quarter") and SHALL ask for it in no other case. It SHALL say that `said` quotes the person's words, `chose` is the reading, and that no number from the data goes in either. An eval case SHALL check that "February" without a year sets it and that a stated year does not.

#### Scenario: An ambiguous month

- **WHEN** the request is "leads in February"
- **THEN** the widget carries `periodReading` with `said` "February"

#### Scenario: A stated year

- **WHEN** the request is "leads in February 2025"
- **THEN** the widget has no `periodReading`
