## ADDED Requirements

### Requirement: A tolerated drop does not block the comparison

`paneloom-eval compare` SHALL treat a case that dropped as tolerated when its pass count after is lower than before and either (a) the two reports have the same runs for it and the count fell by exactly one, or (b) its fraction before is at most 0.2 (at 5 repeats, 0 or 1 passed of 5). A case missing from `after` SHALL NOT be tolerated. Any other drop SHALL block (exit 1). When a re-run holds a case, the same rule SHALL be applied to its re-run count; the re-run SHALL hold only cases that would block, and a tolerated case in it SHALL be exit 2. Tolerated drops SHALL be printed apart from the blocking ones, with the reason, in the text output and in `compare.md`. The exit codes, `--require-gain`, `--min-repeat`, `--current` and the one re-run SHALL otherwise be unchanged, and no committed run record SHALL be edited.

#### Scenario: One run lost at the same repeat

- **WHEN** a case goes from 5/5 to 4/5, or from 3/5 to 2/5, and nothing else drops
- **THEN** `compare` exits 0 (given a gain when `--require-gain`), the table marks the case "tolerated (one run)" and a "Tolerated drops" block lists it with both counts

#### Scenario: A case that was at most 1 of 5

- **WHEN** a case goes from 1/5 to 0/5
- **THEN** it is tolerated and listed

#### Scenario: Any other drop blocks

- **WHEN** a case goes from 5/5 to 3/5, from 2/5 to 0/5, or from 4/5 to 7/10
- **THEN** it is marked DROP and `compare` exits 1

#### Scenario: A missing case

- **WHEN** a case of `before` is absent from `after`
- **THEN** it blocks, whatever its old count

#### Scenario: The re-run uses the same rule

- **WHEN** a case that went from 3/5 to 1/5 has a re-run of 2/5
- **THEN** it is tolerated; with a re-run of 1/5 it still blocks; a case that was already tolerated in the full run and appears in the re-run makes `compare` exit 2

#### Scenario: Gain is still required

- **WHEN** only tolerated drops exist, `--require-gain` is on and the overall pass rate did not rise
- **THEN** `compare` exits 1 and says so, and the tolerated drops are still printed

#### Scenario: Records are not edited

- **WHEN** the change is merged
- **THEN** no file under `docs/eval-runs/` is changed
