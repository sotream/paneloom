## ADDED Requirements

### Requirement: What is tested and what is promised for mail and webhooks

`docs/support.md` SHALL say, under "What is tested", that SMTP delivery is tested against an in-process SMTP server (STARTTLS, implicit TLS, AUTH, a rejected recipient, a dropped connection) and that the webhook sender is tested against in-process HTTPS servers and resolver stubs, in the `check` job, with no external service. Under "What is not promised" it SHALL say that deliverability (SPF, DKIM, DMARC, spam filtering, bounces), a particular mail provider, and a receiver's handling of a webhook are not covered; that delivery is at least once and a receiver deduplicates on the delivery id; that an egress proxy is unsupported; and that the time zone data is the runtime's (Node's ICU).

#### Scenario: The statements

- **WHEN** `docs/support.md` is read
- **THEN** it holds each statement above, and no provider or service is named as supported
