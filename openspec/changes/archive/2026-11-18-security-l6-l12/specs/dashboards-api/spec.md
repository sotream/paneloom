## ADDED Requirements

### Requirement: The dashboard and version lists are paged

`GET /api/v1/dashboards` and `GET /api/v1/dashboards/:id/versions` SHALL take `limit` (an integer from 1 to 200, default 200) and `offset` (an integer from 0, default 0), keep their order, and answer at most `limit` rows after the first `offset`, with `next` in the body: the `offset` of the next page, or `null` on the last. A `limit` or `offset` that is not such an integer SHALL be `400` `invalid_request` with the issue at `/limit` or `/offset`.

#### Scenario: Pages

- **GIVEN** three dashboards
- **WHEN** `GET /api/v1/dashboards?limit=2` is sent, then `?limit=2&offset=2`
- **THEN** the pages have 2 and 1 dashboards, the first `next` is `2` and the second `null`, and together they are the unpaged list in its order

#### Scenario: A bad limit

- **WHEN** `GET /api/v1/dashboards?limit=0`, `?limit=201` and `?offset=-1` are sent
- **THEN** each answer is `400` `invalid_request`
