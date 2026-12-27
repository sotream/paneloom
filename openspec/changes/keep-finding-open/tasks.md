## 1. Backend

- [ ] 1.1 `packages/backend/src/api/findings.ts`: add a function that takes the message rows, `loadRecords` of the source, the dashboard id and `dashboards.chat_from_seq`, and returns the rows with each pending group resolved from the records (`merged`/`kept`, `elsewhere`) and `detail.open` set ("A finding stays open until its groups are decided").
- [ ] 1.2 Same file: add `dashboardsReading(pool, sourceId, table, column, exceptId)`: count the other dashboards of the source whose current version has a widget whose query reads the column (dimension, filter or measure, joined tables included). Set `detail.others` on open findings.
- [ ] 1.3 `chat.ts`: pass `GET` messages, the `finding` of `POST`, and the pick's `finding` through 1.1 and 1.2 (before `withoutHiddenSpellings`).
- [ ] 1.4 `findings.ts` pick route: `409` `finding_decided` for a group resolved by the records, and for a finding at or before `chat_from_seq`. Check it again inside the transaction, after the `sources` row lock.
- [ ] 1.5 `findings.ts` `findingAfterTurn` and the `latest` skip of the synonym finding: do not store a finding whose values are all pending on open findings.
- [ ] 1.6 Same file: add the request grammar and the lookup of "Which finding a request means" (reuse `undecidedOf`; no 2.5 s deadline; copy an open `origin: "ai"` finding).
- [ ] 1.7 `chat.ts`: call it before `handMerge` (also with `widgetId`), and where `MERGE_NOT_SUPPORTED` is set; store both messages with `detail.codeMade` when it answers. Keep the fixed text only when it gives nothing.
- [ ] 1.8 `openapi.ts`: mention the new `409` cases and the added detail fields.

## 2. Frontend

- [ ] 2.1 `src/types.ts`: add `open?`, `others?` to `FindingDetailView`, `elsewhere?` to the group view.
- [ ] 2.2 `src/chat/panel.tsx`: replace `latestFinding` with `detail.open`; read the history again after a response with a finding.
- [ ] 2.3 `src/chat/findings.ts` `layoutOf`: one "Merged in another dashboard." line for the `elsewhere` groups; the "This also changes <n> other dashboard(s)." line above the merge buttons when `others > 0`.

## 3. Checks

- [ ] 3.1 Tests in `packages/backend/test/value-merge.integration.test.ts` for the scenarios of the delta, and a unit test of `layoutOf` for the two new lines.
- [ ] 3.2 Update existing tests that expect no buttons on an older finding or the fixed text with a pending finding. Run the checks of the `verify` skill.
