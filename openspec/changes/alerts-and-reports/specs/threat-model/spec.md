## ADDED Requirements

### Requirement: Alerts, reports and outbound calls are in the threat model

`docs/threat-model.md` SHALL list "outbound webhook and SMTP relay" in its trust boundaries (a fifth and sixth place where the service talks to an address a person chose or to a mail relay) and SHALL add rows to its table of threats, each with a control and an evidence path that exists: server-side request forgery through a webhook destination (the environment allowlist, https only, no userinfo or query, no IP literal in any encoding, every resolved address vetted, IPv4-mapped forms, no redirect, time and size limits); DNS rebinding of a destination (one resolution per attempt, the connection pinned to a vetted address, re-check at every send); the service used as a spam relay or to flood one recipient (editor role, fixed templates, at most 10 recipients, the domain allowlist, the global and per-recipient budgets that fail closed); header injection through a job name, a title or a recipient (fields, not string joins, a control-character refusal, address syntax); the webhook secret, the sealed URL and the SMTP password (sealed with `SECRET_KEY` and the row id, shown once, never logged, the loss of `SECRET_KEY`); a replayed or forged webhook (HMAC-SHA256 over the timestamp, the delivery id and the body, a five-minute window for the receiver, the delivery id as the dedupe key, rotation with an overlap); cost amplification by schedules (the job and period limits, the run path's slots, budget, cost guard and deadline); a data leak by a notice (one typed notice, numbers and time buckets only, no table or bar chart source, hidden columns refused by the run path, a recipient and a destination chosen by an editor and an admin); a job that outlives its creator (the token-revoke pause, the admin list, the stated gap for OIDC people). The "Not covered" section SHALL say that an OIDC person who loses a role or leaves keeps their jobs until an admin pauses or deletes them, that the SMTP relay's own security and deliverability (SPF, DKIM, bounces) are the operator's, that an egress proxy is unsupported, and that the numbers of a report go to whoever is a recipient.

#### Scenario: Rows

- **WHEN** the table of `docs/threat-model.md` is parsed
- **THEN** it has a row for each threat above, and no cell of "Control" or "Evidence" is empty

#### Scenario: Evidence exists

- **WHEN** every repository path named in an "Evidence" cell is resolved
- **THEN** each exists, and the evidence of the new rows names `packages/backend/test/webhook-ssrf.test.ts`, `packages/backend/test/webhook-send.integration.test.ts`, `packages/backend/test/webhook-signing.test.ts`, `packages/backend/test/email.test.ts`, `packages/backend/test/notice.test.ts`, `packages/backend/test/scheduler.integration.test.ts`, `packages/backend/test/alerts.test.ts` and `packages/backend/test/jobs-api.integration.test.ts` (the names of the test files of the implementation)

#### Scenario: Not covered

- **WHEN** the "Not covered" section is read
- **THEN** it has the four statements above
