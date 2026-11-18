## Why

Five points of merged texts that the code and the tests do not follow, or that the text left open. A merged change cannot be edited, so it is corrected here (earlier corrections: `alerts-and-reports-corrections`, `-2` and `-3`).

1. **`SMTP_TIMEOUT` is one deadline.** `email-channel` says the timeout bounds connect, greeting and send together. Since the host is resolved by the system resolver (#364) the lookup came before the deadline, so a slow lookup plus a silent server took up to twice `SMTP_TIMEOUT`. The deadline now starts before the lookup and the transport gets only what is left of it.
2. **A host that does not resolve is a connection error.** `ENOTFOUND` and `EAI_AGAIN` give class `network`, not final, retried, as for webhooks. The code already did this (the library error falls to `network`); the text did not say it.

3. **A viewer's schema answer** (`fk-joins`). The scenario has a viewer call `?samples=n`; `sources-api` gives a viewer with `samples` above 0 a `403`, and code and tests follow that. The viewer calls without `samples`.
4. **The skipped conformance check** (`mysql-adapter`). The text says "none skipped"; `adapter-conformance` says `compile.unsupported-capability` is skipped when the adapter lacks no capability, and the MySQL suite (`packages/data/test/mysql-conformance.integration.test.ts`, line 75) expects exactly that one skip on every server. The text now says so.

5. **Audit entries and SQL** (`notification-delivery`). The scenario "Canaries" says no audit entry holds SQL or a parameter; `audit-log` requires the `alert` and `report` entries to hold `sql` and `params` as a run entry does, and the code does. The audit entry may; the messages, webhook bodies, answers, runs and logs never do.

## What Changes

- `email-channel`: the requirement "SMTP configuration" states the single deadline over lookup, connect, greeting and send, and the class of an unresolvable host.
- Code: `packages/backend/src/notify/smtp.ts` starts the deadline before the lookup and derives the transport timeouts from the remaining time.

- `sources-api` (the requirement "The schema route does not return relations", added by `fk-joins`) and `adapter-conformance` (the requirement "The MySQL adapter passes the whole suite on both flavors", added by `mysql-adapter`): wording only, no code.

## Capabilities

### Modified Capabilities

- `email-channel` (added by `alerts-and-reports`, not yet archived): the requirement "SMTP configuration", given whole.
- `notification-delivery` (from `alerts-and-reports`, not yet archived): the requirement "A notice holds only what the widget shows", given whole.
- `sources-api` and `adapter-conformance` (both from changes not yet archived): the two requirements named above, each given whole.
