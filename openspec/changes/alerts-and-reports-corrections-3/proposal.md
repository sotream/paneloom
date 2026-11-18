## Why

Two points of the merged text of `alerts-and-reports` where the implementation (pull requests 5 and 6) is right and the text is not. A merged change cannot be edited, so they are corrected here (earlier corrections: `alerts-and-reports-corrections` and `alerts-and-reports-corrections-2`). The tester's black-box suite found both and committed them as `it.fails`.

1. **A test send of a job posts the real event type.** `jobs-api` ("Run now and test send") has the alert's test send post a webhook of `type` `test`. The code builds a notice from the job's last data and renders it as any notice, so the body's `type` is the real event (`alert.triggered`, `alert.recovered`, `alert.error`, `report`) with `test: true`, and a receiver sees the shape it will get for real. Only a test of a destination (`POST /webhooks/{id}/test`, `webhook-channel` "Test a destination") sends `type` `test`, because it has no notice.
2. **The lists page by `limit` and `offset`, with `next` the offset of the next page.** `jobs-api` ("Lists, state and history") says `before` (an id) and a `next` that is an id. The other lists of the API (`GET /dashboards`, `GET /tokens`, `GET .../versions`) use `limit`, `offset` and a numeric `next`, and the job lists do the same, so a client has one paging shape.

## What Changes

- `jobs-api`: the test send carries the real event, and the scenario says so; the lists and the run history page by `offset` with a numeric `next`, and there is no `before`.
- Code: none (merged in PR 6). The tester's two `it.fails` become plain tests of the behaviour above.

## Capabilities

### Modified Capabilities

- `jobs-api` (added by `alerts-and-reports`, not yet archived): the requirements "Run now and test send" and "Lists, state and history", each given whole.
