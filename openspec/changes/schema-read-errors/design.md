## Where the schema read is reached

| Route or job | Today, a non-connection `DataError` of the read | After |
| --- | --- | --- |
| `GET /sources/:id/schema` (with and without `variants`) | `502 source_unreachable` | by code (below) |
| `GET /sources/:id/suggestions`, findings (`introspectWithVariants`, `introspect`) | `502 source_unreachable` | by code |
| `POST /generate`, `/dashboards/:id/widgets/:id/edit`, chat (`introspect` for the prompt) | `502 source_unreachable` | by code |
| `POST /dashboards` and `PUT` (`checkDocument`), value rules | `502 source_unreachable` | by code |
| `POST .../widgets/:id/run` (`executeWidget`, audit `unreachable`) | `502 source_unreachable` | `query_timeout` audited `timeout`; `source_error` audited `rejected` without `reason` |
| Jobs (`run-widget` `classOf`) | class `source_unreachable`, retried 3 times | `query_timeout` (transient) or `internal` (not retried) |
| `POST /sources` and `POST /sources/test` | `422 source_unreachable` with `reason` | unchanged |

Mapping, by the code of the `DataError`: `connection_failed`/`connection_closed` stay `502 source_unreachable`; `timeout` is `504 query_timeout` ("The query took too long.", the code and text `executeWidget` already uses); `cancelled` passes up unchanged (introspection takes no abort signal today, so it cannot arise; if it did, `executeWidget` already answers it as a client that went away); all other codes are `502 source_error`, "The data source returned an error." (fixed, never the driver text).

## Decisions

- **A new code `source_error`, not an existing one.** `query_rejected` (422) means the stored query is wrong and asks the person to edit the widget; a schema read failure is not that. `internal` (500) would hide that the source answered. `502` says the source is the party that failed.
- **Registration and test are not narrowed.** Their `422 source_unreachable` with `reason` is specified and the forms choose their sentence by `reason` (`other` for an unknown one). Only the stored-source paths change. In code: when a caller passes its own `onUnreachable` (the two 422 paths), every `DataError` of the read goes to it as today.
- **Jobs stay minimal.** `query_timeout` is already in the transient set and in `classOf`. `source_error` falls to `internal` (existing class, text "Something went wrong in Paneloom…"), not transient: a permission error does not heal in 2 minutes. No new error class.
- **Audit status of a widget run with `source_error`: `rejected`.** The metrics statuses are a closed list; adding one for this is not worth it. Owner may prefer a new status.
- **Log:** one `warn` with `{ code, sourceId }`; no driver text, SQL or values.
- **Frontend copy:** `source_error`: "The data source returned an error. Ask an admin to check that its database user can read the tables."; `query_timeout` on source screens: "The data source took too long to answer. Try again."; widget code `E_SOURCE_ERROR`. No Retry for `source_error` in the Ask AI panel (a 502, but trying again does not help); `query_timeout` (504) keeps the 5xx Retry. Today an unknown code shows the generic "Something went wrong. Try again." on source screens, so no screen says "could not be reached" for the new code.

## Risks

- A permission error that used to read "could not be reached" now reads as a source error: clients that match `source_unreachable` for this case (none in the repository besides the frontend) see a new code. `docs` for the API list it.
- The scheduled-alert state (`lastErrorClass`) shows `internal` for `source_error`; the activity log has the code in the `warn` line.
