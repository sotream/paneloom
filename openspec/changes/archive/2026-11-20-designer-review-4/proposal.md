## Why

The designer reviewed the Connect dialog, the Sources cards and the cost refusal, and the lead approved her decisions. Merged and unarchived changes are not edited, so this change records them as MODIFIED deltas by requirement name with the whole text, and carries the code in one pull request.

## What changes

1. **SSL mode "Default" hint**: "Verifies the server for remote hosts. No encryption for localhost." (was "Verify full, and Disable for localhost. ..."). Owner: living `source-screens`, "Connect PostgreSQL" (`openspec/specs/source-screens/spec.md`).
2. **Untrusted certificate**: "The server's certificate could not be verified. Paste its CA certificate under Advanced, or choose Encrypt without verifying if you trust the network." The text is the app's (`certificate_untrusted` in `packages/frontend/src/messages.ts`); the backend sends only the `reason`. Owner: living `source-screens`, "Messages for a failed connection".
3. **Cost guard note only in Connect**: "The query cost guard is not available for this source." is its own paragraph of the Test connection success Notice and is removed from the Sources card. Owners: living `source-screens` "Test connection"; "The list says when the cost guard is not available for a source" (added by the unarchived `mysql-adapter`, `openspec/changes/mysql-adapter/specs/source-screens/spec.md`) now says the list shows none. The frontend reads an optional `capabilities: { estimate: false }` in the answer of `POST /api/v1/sources/test`; the backend does not send it yet (backend change, not in this pull request; the Connect form is PostgreSQL only until `mysql-adapter` 3.5, so the line cannot show today).
4. **Cost refusal, reason `cost`**: no numbers: "This query is expected to be very heavy for the data source. Narrow the period or add a filter." `rows` keeps its numbers. Owner: living `frontend-components`, "A widget too expensive to run". The API's refusal message (`packages/backend/src/api/cost-guard.ts`, `refusalSentence`) KEEPS the cost numbers: it is the API and admin/audit-facing message, which may carry numbers. The UI sentence drops them for the `cost` reason because it is person-facing. The backend is not changed.
5. **Edit widget**: on that refusal Retry is replaced by "Edit widget" (secondary, opens the inspector on Edit); a viewer sees the text only. Needs an optional `errorAction` on the design-system `WidgetShell` (`null` = no footer); living `widget-shell`, "States".

## Capabilities

### Modified Capabilities

- `source-screens`: "Connect PostgreSQL", "Messages for a failed connection", "Test connection", "The list says when the cost guard is not available for a source".
- `frontend-components`: "A widget too expensive to run".
- `widget-shell`: "States".

## Impact

`packages/frontend` (`messages.ts`, `screens/Sources.tsx`, `api.ts`, `canvas/error-codes.ts`, `canvas/index.tsx`), `packages/design-system/src/WidgetShell.tsx`, tests, `docs/ui.md`. Tester files are not edited; the lines that change are listed in the pull request. No API, store or prompt change.
