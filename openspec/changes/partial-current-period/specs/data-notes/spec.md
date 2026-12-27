## ADDED Requirements

### Requirement: The note for several partial periods

When `lastCount` is N, 2 or more, the partial note of a `LineChart` SHALL read "Last N <bucket>s are partial · data until <date>". With a partial first bucket too it SHALL read "First <bucket> and last N <bucket>s are partial · data <from> – <until>". A date that is absent is left out with its words. One partial end reads as before.

#### Scenario: Two partial months

- **WHEN** `lastCount` is 2 for a month bucket and `until` is 2026-12-02, with data crossing a year
- **THEN** the note reads "Last 2 months are partial · data until 2 Dec 2026"
