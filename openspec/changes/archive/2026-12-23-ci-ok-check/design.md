## Decisions

- **One aggregate job instead of a list of names.** Approved by the owner on 2026-12-23. The GitHub settings then never change when a job is added, renamed or split.
- **`if: always()`.** Without it a failed dependency skips the job, and a skipped required check counts as passed.
- **Cancelled is red.** A run stopped half way proves nothing.

## Rejected

- Requiring all names except `integration`: a pull request with failing integration tests could be merged.
- Splitting `integration` without a matrix: four copies of one job, and each new part would need a change in the settings.
