## ADDED Requirements

### Requirement: A refused export shows the cost-guard sentence

When the export answers `422` `query_too_expensive`, the Export data section SHALL show the same sentence as the widget's run error for that answer (built from the answer's `reason`, `estimated` and `limit`), not the generic "The file could not be created. Try again." The other failure sentences of the section are unchanged.

#### Scenario: Too expensive

- **WHEN** the export answers `422` `{ error: "query_too_expensive", reason: "rows", estimated: 9000000, limit: 5000000 }`
- **THEN** the Notice shows the sentence the widget shows for that answer, and not "The file could not be created. Try again."
