## ADDED Requirements

### Requirement: The generated direction line is copied

The "Assumptions:" section of the text built for another AI tool SHALL list the model's assumptions and then the generated direction lines of `widget-assumptions` (same helper, same strings, the legacy direction sentence hidden as there), each as `- <line>`. The section SHALL appear when either exists.

#### Scenario: A KpiCard

- **WHEN** a `KpiCard` with `polarity` `higher_is_better` and one assumption is copied
- **THEN** the section is "Assumptions:", "- <the assumption>", "- Higher is better"

#### Scenario: Only a generated line

- **WHEN** a `KpiCard` with no assumptions and no polarity is copied
- **THEN** the section holds "- Direction unclear: a rise is not marked as good or bad"

#### Scenario: A chart

- **WHEN** a `BarChart` with no assumptions is copied
- **THEN** there is no "Assumptions:" section, as before
