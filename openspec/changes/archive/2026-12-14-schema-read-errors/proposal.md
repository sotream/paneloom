## Why

`readSchema` (`packages/backend/src/api/access.ts`) turns every `DataError` of the schema read into `502 source_unreachable` ("The data source could not be reached."). A statement timeout, a permission error on a catalog query or any other failure of the read is shown as "the source is down", which is wrong and sends people to look at the network. `withSource` already maps only `connection_failed` and `connection_closed` to unreachable; `readSchema` is the over-broad one. The spec says only that an unreachable source answers `502 source_unreachable`; it does not say what other failures answer.

## What Changes

- The schema read maps by code: connection failures stay `502 source_unreachable`; `timeout` is `504 query_timeout`; `cancelled` passes up unchanged; every other code is a new `502 source_error` with a fixed message. One `warn` log line carries the code.
- Registration and `POST /api/v1/sources/test` keep `422 source_unreachable` with `reason` (not changed).
- Jobs: `query_timeout` is already transient and mapped; `source_error` becomes the class `internal` (not retried).
- Frontend: sentences for `source_error` and `query_timeout` on source screens, the widget code `E_SOURCE_ERROR`, no Retry for `source_error` in the Ask AI panel.

## Impact

Specs: `sources-api` (Schema modified; Schema read failures added), `dashboards-api` (Run a widget), `frontend-components` (Widget error codes; Source read failure texts), `chat-panel` (Retry). Code: `access.ts`, `execute-widget.ts`, `messages.ts`, `canvas/error-codes.ts`, `chat/model.ts`. No new dependency, no write path, no telemetry.
