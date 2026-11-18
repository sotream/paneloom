## ADDED Requirements

### Requirement: The token list is paged

`GET /api/v1/tokens` SHALL take `limit` (1 to 200, default 200) and `offset` (from 0, default 0) as `GET /api/v1/dashboards` does, keep its order, and answer `{ tokens, next }`.

#### Scenario: Pages

- **GIVEN** three tokens
- **WHEN** `GET /api/v1/tokens?limit=2` is sent, then `?limit=2&offset=2`
- **THEN** the pages have 2 and 1 tokens, `next` is `2` and then `null`
