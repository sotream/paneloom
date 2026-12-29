## ADDED Requirements

### Requirement: Only new breakage counts

A widget SHALL be affected only for an issue (the same column and problem) it has against the new columns and does not have against the source's current columns. The preview, the 409 check and the replacement SHALL count alike.

#### Scenario: Already broken

- **WHEN** a widget already misses a column and the new file has the same columns
- **THEN** it is not counted and nothing asks to confirm
