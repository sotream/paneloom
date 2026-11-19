Spec and code. Amends the move of `dashboards-api` and the `access` entries of `audit-log`.

## 1. Move clears the chat

- [x] 1.1 `PUT /dashboards/{id}` with another `sourceId`: delete the dashboard's messages and write the `access` entry in the move's transaction
- [x] 1.2 Tests in `clear-chat-on-move.integration.test.ts`: cleared; same source keeps; a failing audit write rolls the move back; a refused or hidden caller clears nothing
- [x] 1.3 `docs/api.md`, `docs/security.md`, `CHANGELOG.md`
