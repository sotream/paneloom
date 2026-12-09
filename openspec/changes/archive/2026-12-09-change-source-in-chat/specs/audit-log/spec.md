## MODIFIED Requirements

### Requirement: Changes of access are recorded

This requirement extends "What is recorded" of the living `audit-log`. A grant, a change of a grant's level, a revoke, a change of `access` and a cross-source move of a dashboard and a change of a dashboard's source in the chat SHALL write one entry of the new kind `access` in the same transaction as the change, with the actor, `dashboardId` or `sourceId`, status `ok` and a `text` of one of these shapes: `Granted <level> on dashboard <title> to <kind> <name>`, `Changed <title> for <kind> <name> to <level>`, `Revoked <level> on source <name> from <kind> <name>`, `Set dashboard <title> to restricted`, `Set source <name> to open`, and, for a dashboard moved to another source, `Cleared the chat of dashboard <title> (source changed)` (written by the move, with the new source's id as `sourceId`) and `Changed the source of dashboard <title>` (written by `POST /dashboards/{id}/source` when it keeps the chat, with the new source's id as `sourceId`; it is the entry Activity shows for the change; the title is a label and the text holds no chat text, no message count and no id). A user SHALL be named by the display label without an email address, a group by its name, a token by its name; the text SHALL NOT hold an id of a person, a token value or a credential. A refused request (a `404` or `403` by grant) SHALL write no entry; it SHALL count in `paneloom_access_denied_total{resource,verb}` and write one `info` log line with the actor id, the route template and the status, never the id asked for. The kind check of the store SHALL accept `access`. `GET /runs` stays `admin` only and filters by the new kind like the others.

#### Scenario: A grant is recorded

- **WHEN** an admin grants `view` on a dashboard to the group `finance`
- **THEN** one `access` entry with the admin as actor and "Granted view on dashboard ... to group finance" exists, in the same transaction as the grant

#### Scenario: A refusal is not a row

- **WHEN** a caller with no grant sends 50 requests for one restricted dashboard
- **THEN** the audit has no new row, the counter has risen by 50 and the log lines name no dashboard id

#### Scenario: A failed grant leaves no entry

- **WHEN** a grant fails (`400`, or the transaction rolls back)
- **THEN** no `access` entry is stored

#### Scenario: A move is recorded

- **WHEN** an editor moves a dashboard to another source
- **THEN** one `access` entry "Cleared the chat of dashboard <title> (source changed)" exists, in the move's transaction

#### Scenario: A source change in the chat is recorded

- **WHEN** an editor changes the source of a dashboard in the chat and the chat is kept
- **THEN** one `access` entry "Changed the source of dashboard <title>" exists, in the same transaction as the change, and Activity lists it
