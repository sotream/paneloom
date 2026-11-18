## Why

Two points of the merged text of `alerts-and-reports` that the implementation settled (pull requests 5 and 6) or that the tester found. A merged change cannot be edited, so they are corrected here (the first correction change is `alerts-and-reports-corrections`).

1. **`measure` and `point` are keys of an alert.** `specs/alerts` ("What an alert watches") gives a line chart a `measure` (an alias of the query) and a `point` (`last` or `previous`), and the alert handler reads them, but the key list of `POST /alerts` in `specs/jobs-api` ("Create and change an alert") does not name them, so the API text and the alert text disagree. The API accepts them and answers them; for a `KpiCard` each is `400` at its path.
2. **An entry of `WEBHOOK_ALLOWED_NETWORKS` that holds a metadata address is a configuration error.** The text of `specs/webhook-channel` ("Every resolved address is vetted, and the connection is pinned") says an entry must lie wholly inside the private or loopback ranges, and that a metadata address can never be allowed. `fc00::/7` lies inside the private range but holds `fd00:ec2::254`, so allowing it would allow the metadata address. The code refuses it (the tester's `parseNetworks("fc00::/7")` case first read this as a bug); the decision is that the code is right and the text is amended. An operator lists the narrower range that holds the receiver.

## What Changes

- `jobs-api`: `measure?` and `point?` join the key list of an alert; the alert's JSON holds them when set.
- `webhook-channel`: an entry that holds a metadata address is a configuration error, with `fc00::/7` and `fd00::/8` as examples and a narrower range as the way out.
- Code: none for the first point (merged in PR 6); the second is the code as merged (`parseNetworks`); the tester's `it.fails` for `fc00::/7` becomes a plain test of the refusal.

## Capabilities

### Modified Capabilities

- `jobs-api` and `webhook-channel` (added by `alerts-and-reports`, not yet archived): the requirements below, each given whole.
