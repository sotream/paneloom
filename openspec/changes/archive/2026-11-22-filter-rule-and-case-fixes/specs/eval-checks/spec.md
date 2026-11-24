## ADDED Requirements

### Requirement: A scale bound is not a number from the data

This requirement extends "Checks for assumptions and polarity". Before `assumptions_present` tests an assumption for a number that looks like data (three or more digits, or a grouped number), it SHALL remove the bounds of a percentage scale: `0 to 100`, `0-100` and `0–100` (spaces allowed around the dash or "to", matched as whole numbers) and `100 %` or `100%`, but not when the bound ends a grouped number (a digit right before it, or a digit and one `.`, `,` or space: "12,100%", "1 100%"; a comma after a word, as in "a percentage, 0-100", does not count). Any other number of three or more digits SHALL still fail the check.

#### Scenario: A percentage scale

- **WHEN** an assumption is "Values are read as percentages from 0 to 100."
- **THEN** `assumptions_present` passes for it

#### Scenario: A number from the data

- **WHEN** an assumption is "There are about 4500 leads.", "Read from 0 to 100; the peak was 873.", "Revenue grew 12,100%." or "Hosts ran at 1 100% of plan."
- **THEN** `assumptions_present` fails
