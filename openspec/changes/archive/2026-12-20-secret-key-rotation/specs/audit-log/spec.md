## ADDED Requirements

### Requirement: A rekey run is recorded

A `paneloom rekey` run that changed or found unreadable at least one value SHALL write one `settings` entry with `text` "Credentials re-encrypted: <n> changed, <m> unreadable", `status` `ok` when none is unreadable and `failed` otherwise, the actor `actor_kind` `cli`, `actor_label` `cli` and no `actor_id` (like the job entries' `scheduler` label), no `sql`, no `params`. The entry SHALL hold no value, key or key id. A dry run and a run that changes nothing SHALL write none.

#### Scenario: A run and a rerun

- **WHEN** a rekey changes 3 values and is run again
- **THEN** `GET /api/v1/runs?kind=settings` lists one entry "Credentials re-encrypted: 3 changed, 0 unreadable" with status `ok`, actor kind and label `cli` and no actor id, and the rerun and a dry run added none
