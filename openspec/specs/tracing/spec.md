# tracing Specification

## Purpose
TBD - created by archiving change add-limits-and-metrics. Update Purpose after archive.

## Requirements

### Requirement: Trace context

For every request the service SHALL read the `traceparent` header; if it is a valid W3C value (version `00`, 32 hex trace id not all zero, 16 hex parent id not all zero, 2 hex flags) the trace id is kept, otherwise a new random trace id is generated; `tracestate` SHALL be ignored. The trace id SHALL be a field `traceId` of every log line written for that request, a field `traceId` of the audit entry the request writes, and SHALL be returned in a response header `traceparent` with the same trace id, a new span id and the incoming flags (`01` when generated). Calls from that request to the model host SHALL carry a `traceparent` with the same trace id and a new span id; calls to a data source SHALL carry none. Nothing from the header other than the trace id SHALL be logged, and an invalid header SHALL be ignored without an error.

#### Scenario: Incoming id is kept

- **WHEN** a request carries `traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`
- **THEN** its log line and its audit entry have `traceId` `4bf92f3577b34da6a3ce929d0e0e4736` and the response `traceparent` starts with `00-4bf92f3577b34da6a3ce929d0e0e4736-` and a different span id

#### Scenario: Invalid header

- **WHEN** a request carries `traceparent: junk` or an all-zero trace id
- **THEN** a fresh trace id is generated and the request is unaffected

#### Scenario: Forwarded to the model, not to the source

- **WHEN** a generation runs against a fake model host and a recording test source
- **THEN** the model host received a `traceparent` with the request's trace id and the source received none

#### Scenario: Old entries

- **WHEN** audit entries written before this change are read
- **THEN** their `traceId` is `null`
