type Op = { summary: string; body?: string[]; query?: string[]; codes: number[]; csv?: boolean; file?: boolean };
type Doc = Record<string, Record<string, Op>>;

const err = [401];
/** One entry per route, method in lower case. The same table drives the test that compares document and routes. */
export const operations: Doc = {
  "/api/v1/session": { get: { summary: "Check the token; expiresAt is the credential's expiry (ISO 8601) or null", codes: [200, ...err] } },
  "/api/v1/sources": {
    get: { summary: "List sources, each with dashboardCount (the number of dashboards that use it, from one GROUP BY), restricted (true when the source is restricted) and, for a CSV source whose file was replaced, replacedAt; only the sources the caller may use are listed", codes: [200, ...err] },
    post: {
      summary: "Register a PostgreSQL source (type postgres) or a MySQL or MariaDB source (type mysql: port? default 3306, no schema, a mysql:// url whose only query parameter is sslmode) with url (a URL with a user and a password) or with host, database, user and password (port?, sslmode? verify-full, no-verify or disable, never both); caCertificate? is a PEM bundle of up to 256 certificates and 512 KB; key? is derived from the name when absent; 422 carries reason (host_unreachable, auth_failed, database_missing, schema_missing, ssl_required, ssl_unsupported, certificate_untrusted, ssl_failed, auth_unsupported, other) and, for auth_unsupported when the driver named it, plugin; the source view has hasCaCertificate, tableCount (tables, views and materialized views the role could read at the last introspection; absent until one), flavor (mysql or mariadb, for a mysql source), when the role can create tables warnings, and capabilities { estimate: false } when the cost guard is on and the source cannot be estimated; 422 source_host_blocked (one fixed message, no reason) for a host that is or resolves to a metadata, link-local, unspecified, multicast or reserved address, or lies outside SOURCE_ALLOWED_NETWORKS when it is set; no connection is made.",
      body: ["name", "type", "key?", "url?", "host?", "port?", "database?", "user?", "password?", "schema?", "sslmode?", "caCertificate?", "currency?"], codes: [201, 400, 409, 413, 415, 422, 429, ...err],
    },
  },
  "/api/v1/sources/test": {
    post: {
      summary: "Admin: try a connection and store nothing. The fields only (type? postgres, the default, or mysql; host, database, user, password, port?, sslmode?, schema? for postgres, caCertificate?); 200 { ok, tables, truncated?, capabilities? } (capabilities { estimate: false } when the cost guard is on and the source cannot be estimated) or 422 with reason (and plugin for auth_unsupported); limited per actor and over all actors; 422 source_host_blocked (one fixed message, no reason) for a host that is or resolves to a metadata, link-local, unspecified, multicast or reserved address, or lies outside SOURCE_ALLOWED_NETWORKS when it is set; no connection is made.",
      body: ["host", "database", "user", "password", "type?", "port?", "schema?", "sslmode?", "caCertificate?"], codes: [200, 400, 403, 413, 415, 422, 429, ...err],
    },
  },
  "/api/v1/sources/csv": {
    post: { summary: "Upload a CSV file as a source (raw text/csv body)", query: ["name", "key?", "currency?"], csv: true, codes: [201, 400, 409, 413, 415, 422, 429, 503, ...err] },
  },
  "/api/v1/sources/{id}": {
    get: { summary: "Get a source, with access { mode open or restricted, level admin or use }, the caller's own level, and replacedAt (the time of the last file replacement, absent when the file was never replaced); a source the caller may not see is the 404 of an unknown id", codes: [200, 404, ...err] },
    patch: { summary: "Set the currency of a source (the one field that can change)", body: ["currency"], codes: [200, 400, 404, 413, 415, ...err] },
    delete: { summary: "Delete a source; with dashboards=N, also its N dashboards (409 dashboards_changed when the number differs, 409 source_in_use without it)", query: ["dashboards?"], codes: [204, 400, 404, 409, ...err] },
  },
  "/api/v1/sources/{id}/csv": {
    put: {
      summary: "Replace the file of a CSV source (raw text/csv or text/tab-separated-values body): same table name, columns compared by name; 409 widgets_affected with a preview unless affected=N is the number of affected widgets; 409 source_not_csv, 409 source_changed; answers 200 { source, changes, dashboards } where source carries replacedAt and dashboards lists only the dashboards with affected widgets (id, title, widgets with id, title, type, columns)",
      query: ["affected?"], csv: true, codes: [200, 400, 404, 409, 413, 415, 422, 429, 503, ...err],
    },
  },
  "/api/v1/sources/{id}/csv/preview": {
    post: { summary: "Compare a file with the data of a CSV source, changing nothing: rows, columns kept, retyped, added and removed, every dashboard of the source with the widgets that would break", csv: true, codes: [200, 404, 409, 413, 415, 422, 429, 503, ...err] },
  },
  "/api/v1/sources/{id}/job-counts": { get: { summary: "The numbers of alerts and reports of all dashboards of a source (admin only), for the delete dialog: { alerts, reports }", codes: [200, 404, ...err] } },
  "/api/v1/sources/{id}/schema": { get: { summary: "Introspect a source; a hidden column has redacted and hiddenBy (setting or pattern); samples above 0 need editor or admin and the setting Send sample values; variants=1 (editor or admin, 403 for a viewer, 400 for another value) adds variants to a text column: groups of raw values that differ only in case, white space or Unicode form, with their row counts, never sent to a model", query: ["samples?", "variants?"], codes: [200, 400, 403, 404, 502, ...err] } },
  "/api/v1/settings": {
    get: { summary: "Read settings and where data goes (model.target and cityNames.target, the place of the model, for an admin only, absent for an editor or a viewer); redactColumns for an admin only, absent for an editor or a viewer; redactColumnsCount (the number of entries) for every role; cityNames { sent, provider, location, target, categories { cityNames } } (the line \"City names\": sent follows categoryValues; the separate request that suggests spelling synonyms); for an editor or an admin also jobs { email { available, allowedDomains }, webhooks { available, allowedHosts }, minPeriodMinutes } (what the server can send; no SMTP host, credential or sender), absent for a viewer", codes: [200, ...err] },
    put: { summary: "Admin: change settings; the answer is the GET body with redactColumns, redactColumnsCount and jobs; jobs in the body is 400 (unknown key)", body: ["includeSamples", "redactColumns?", "categoryValues", "qualitySignals", "rpLogout?"], codes: [200, 400, 413, 415, ...err] },
  },
  "/api/v1/alerts": {
    get: { summary: "Editor: list alerts, newest first, as { alerts, next } (limit? 1 to 200, default 50, offset?; dashboardId?, state? ok, triggered or error, enabled? true or false); the alert view carries no groups and no role of its creator; disabledReason null, manual, creator_token_revoked, access_lost or invalid_schedule; read-only failedChecks (the failed checks in a row), heldByQuietTime (boolean: true while the alert is triggered and its trigger was not sent because of the quiet time), dashboardTitle and widget { title, component, display { format, decimals, unit, currency } } or null when the widget is gone, read from the store with no source statement", query: ["dashboardId?", "state?", "enabled?", "limit?", "offset?"], codes: [200, 400, 403, ...err] },
    post: {
      summary: "Editor: create an alert on a KPI card or a line chart: condition { operator gt gte lt lte eq neq, threshold }, schedule { everyMinutes }, at least one of recipients (at most 10 addresses) and webhookIds (at most 3 destinations); 422 not_alertable, channel_unavailable, recipient_not_allowed; 409 jobs_limit; the answer holds state, nextRunAt and no secret",
      body: ["name", "dashboardId", "widgetId", "condition", "schedule", "recipients?", "webhookIds?", "enabled?", "forChecks?", "cooldownMinutes?", "renotifyMinutes?", "onNoData?", "measure?", "point?"], codes: [201, 400, 403, 404, 409, 413, 415, 422, ...err],
    },
  },
  "/api/v1/alerts/{id}": {
    get: { summary: "Editor: get an alert (the view of the list, with failedChecks, heldByQuietTime, dashboardTitle and widget)", codes: [200, 403, 404, ...err] },
    patch: { summary: "Editor: change any key of the create body but dashboardId; a changed widgetId, condition, measure or point resets the state to ok without a notice; enabled false sets disabledReason manual", body: ["name?", "dashboardId?", "widgetId?", "condition?", "schedule?", "recipients?", "webhookIds?", "enabled?", "forChecks?", "cooldownMinutes?", "renotifyMinutes?", "onNoData?", "measure?", "point?"], codes: [200, 400, 403, 404, 413, 415, 422, ...err] },
    delete: { summary: "Editor: delete an alert with its runs and pending deliveries", codes: [204, 403, 404, ...err] },
  },
  "/api/v1/alerts/{id}/run": { post: { summary: "Editor: check once, as a scheduled check does, and change nothing; { status, value, formatted, conditionMet, errorClass? }; records a manual run; limited per actor with the test sends", codes: [200, 403, 404, 429, ...err] } },
  "/api/v1/alerts/{id}/test": { post: { summary: "Editor: send a notice marked [Test] to every channel once; { results: [{ channel, target, status, class }] }; changes no state; limited per actor with the run calls", codes: [200, 403, 404, 429, ...err] } },
  "/api/v1/alerts/{id}/runs": { get: { summary: "Editor: the last 100 runs of an alert, newest first, each with its deliveries (`httpStatus`: the receiver's answer code or null; no address, URL or value but the number read)", query: ["limit?", "offset?"], codes: [200, 400, 403, 404, ...err] } },
  "/api/v1/reports": {
    get: { summary: "Editor: list reports, newest first, as { reports, next } (limit? 1 to 200, default 50, offset?; dashboardId?, state? ok or error, enabled? true or false); the report view carries no groups and no role of its creator; read-only misfireGraceMinutes (JOBS_MISFIRE_GRACE), dashboardTitle, cards (the KPI cards it would send now) and lastRun { status, scheduledFor, finishedAt, cards { ok, noData, unavailable } or null, skipReason missed or null } of the newest scheduled run, or null, read from the store with no source statement", query: ["dashboardId?", "state?", "enabled?", "limit?", "offset?"], codes: [200, 400, 403, ...err] },
    post: {
      summary: "Editor: create a report of KPI cards (widgetIds? up to 12, default all in layout order): schedule { frequency daily, weekly or monthly, time HH:MM, weekdays?, dayOfMonth? } in an IANA timezone, at least one of recipients and webhookIds; 422 not_reportable, channel_unavailable, recipient_not_allowed; 409 jobs_limit",
      body: ["name", "dashboardId", "widgetIds?", "schedule", "timezone", "recipients?", "webhookIds?", "enabled?"], codes: [201, 400, 403, 404, 409, 413, 415, 422, ...err],
    },
  },
  "/api/v1/reports/{id}": {
    get: { summary: "Editor: get a report (the view of the list, with dashboardTitle, cards, lastRun and misfireGraceMinutes)", codes: [200, 403, 404, ...err] },
    patch: { summary: "Editor: change any key of the create body but dashboardId; a changed schedule or timezone, or a resume, schedules the next send from now", body: ["name?", "dashboardId?", "widgetIds?", "schedule?", "timezone?", "recipients?", "webhookIds?", "enabled?"], codes: [200, 400, 403, 404, 413, 415, 422, ...err] },
    delete: { summary: "Editor: delete a report with its runs and pending deliveries", codes: [204, 403, 404, ...err] },
  },
  "/api/v1/reports/{id}/run": { post: { summary: "Editor: run the cards once and answer { status, items, subject, text }; nothing is sent and the state does not change; records a manual run; limited per actor with the test sends", codes: [200, 403, 404, 429, ...err] } },
  "/api/v1/reports/{id}/test": { post: { summary: "Editor: send the report marked [Test] to every channel once; { results: [{ channel, target, status, class }] }; limited per actor with the run calls", codes: [200, 403, 404, 429, ...err] } },
  "/api/v1/reports/{id}/runs": { get: { summary: "Editor: the last 100 runs of a report, newest first, each with its lines and deliveries (`httpStatus`: the receiver's answer code or null)", query: ["limit?", "offset?"], codes: [200, 400, 403, 404, ...err] } },
  "/api/v1/webhooks": {
    get: { summary: "Editor: list webhook destinations (id, name, host, port; never the URL or the secret), each with usedBy { alerts, reports }: the attached jobs the caller can see at edit (an admin's counts are complete), never a job id or name", codes: [200, 403, ...err] },
    post: { summary: "Admin: create a destination; the URL is checked against WEBHOOK_ALLOWED_HOSTS (422 webhook_blocked with reason, 422 channel_unavailable) and sealed; the answer holds secret once; 409 webhook_name_taken, webhooks_limit", body: ["name", "url"], codes: [201, 400, 403, 409, 413, 415, 422, ...err] },
  },
  "/api/v1/webhooks/{id}": {
    get: { summary: "Editor: get a destination (host, port, urlSet, secretSet, secretRotatedAt, previousSecretUntil, usedBy { alerts, reports } counted over the jobs the caller can see at edit)", codes: [200, 403, 404, ...err] },
    patch: { summary: "Admin: change name and/or url (checked and sealed again; the secret does not change)", body: ["name?", "url?"], codes: [200, 400, 403, 404, 409, 413, 415, 422, ...err] },
    delete: { summary: "Admin: delete a destination that no job uses (409 webhook_in_use with jobIds and jobs [{ id, kind, name }] in the same order)", codes: [204, 403, 404, 409, ...err] },
  },
  "/api/v1/webhooks/{id}/rotate": { post: { summary: "Admin: new secret, shown once; the previous one signs too for 24 hours", codes: [200, 403, 404, ...err] } },
  "/api/v1/webhooks/{id}/test": { post: { summary: "Admin: send one signed request of type test, once, through the same checks and limits; { status sent, failed or blocked, class, reason? }; limited per actor with the run calls", codes: [200, 403, 404, 429, ...err] } },
  "/api/v1/dashboards": {
    get: { summary: "List dashboards, each with createdAt, restricted (true when the dashboard is restricted), level (view, edit or manage: the caller's own level, as access.level of the dashboard, never the grants), its layout (x, y, w, h, type and title per widget; title is the widget's title, a Filter's label, absent with neither) widgetCount and, for a caller with edit or manage level only, brokenWidgets (the number of widgets of the current version that no longer fit the columns of a CSV source, 0 for other sources; computed on each request), no queries or data; only the dashboards the caller may see are listed; sourceId limits the list to one source", query: ["sourceId?", "limit?", "offset?"], codes: [200, 400, ...err] },
    post: { summary: "Store a dashboard", body: ["sourceId", "dashboard"], codes: [201, 400, 404, 413, 415, 422, 502, ...err] },
  },
  "/api/v1/dashboards/{id}": {
    get: { summary: "Get a dashboard, with access { mode open or restricted, level view, edit or manage }, the caller's own level and never the list of grants, and layoutRevision (the layout saves into the current version since it was stored); a hidden dashboard is the 404 of an unknown id, a visible one below the need is 403 forbidden; sourceLocked is true once any version has held a widget (its source can no longer change)", codes: [200, 404, ...err] },
    put: { summary: "Save a new version (layoutRevision 0); sourceId (optional) moves a dashboard that has never had a widget to another source, 409 source_locked otherwise; layoutRevision (optional, the app always sends it) must be the current one; 409 version_conflict has currentVersion and currentLayoutRevision", body: ["baseVersion", "layoutRevision?", "dashboard", "change?", "sourceId?", "appliesMessageId?"], codes: [200, 400, 404, 409, 413, 415, 422, 502, ...err] },
    delete: { summary: "Delete a dashboard", codes: [204, 404, ...err] },
  },
  "/api/v1/dashboards/{id}/layout": {
    put: { summary: "Editor: save a move or a resize into the current version, no new version: layout is { <widget id>: { col, row, w, h } } for exactly the widgets of the current version; checked against the layout rules only (no source is read, no query runs); answers the dashboard view with layoutRevision one higher; 409 version_conflict with currentVersion and currentLayoutRevision when baseVersion or layoutRevision is not current", body: ["baseVersion", "layoutRevision", "layout"], codes: [200, 400, 403, 404, 409, 413, 415, 422, ...err] },
  },
  "/api/v1/dashboards/{id}/job-counts": { get: { summary: "The numbers of alerts and reports of a dashboard that the caller may list (edit needed), for the delete dialog: { alerts, reports }", codes: [200, 404, ...err] } },
  "/api/v1/dashboards/{id}/source": { post: { summary: "Move a dashboard that has never had a widget to another source from the chat, without a version; the chat stays and the model sees only the messages after the change, unless the old source is restricted (then the chat is cleared); answers the dashboard and chatCleared. Needs edit on the dashboard and use on both sources", body: ["baseVersion", "sourceId"], codes: [200, 400, 404, 409, ...err] } },
  "/api/v1/dashboards/{id}/versions": { get: { summary: "List versions, each with the widget it changed, what a person changed, its actor ({ you, label } or null) and, for a revert, the version it restored (restoredFrom), and on the newest entry restoredUnchanged (true while the dashboard still equals the version it restored, title left out); widgetId limits the list to one widget", query: ["widgetId?", "limit?", "offset?"], codes: [200, 400, 404, ...err] } },
  "/api/v1/dashboards/{id}/versions/{version}": { get: { summary: "Get one version", codes: [200, 404, ...err] } },
  "/api/v1/dashboards/{id}/revert": {
    post: { summary: "Revert to an earlier version (as a new version; the dashboard keeps its current name, except that undoTurn: true on the Undo of the latest chat turn takes back the name that turn changed, never AI\u2019s first name); adds none (200 with the current dashboard) when the dashboard was just restored from that version and is unchanged, and replaces an unchanged restore row when another version is restored", body: ["toVersion", "change?", "undoTurn?"], codes: [200, 400, 404, 409, 413, 415, ...err] },
  },
  "/api/v1/dashboards/{id}/widgets/{widgetId}/run": {
    post: { summary: "Run the query of a widget, read-only; the optional body { filters: [{ filterId, value }] } applies dashboard filters; a joined widget may add hints { indexes?, view? } (CREATE INDEX or CREATE VIEW text to read, never run) to the 200 answer and to a 422 query_too_expensive body; a 422 query_rejected caused by a column carries problem (column_missing or column_type_changed), column and, for a changed type, received and allowed (type names, never a cell); the 200 answer of a widget with unasked filters may carry notCounted { rows, total, from?, until? }, the rows those filters leave out of the rows that pass every other filter, and the first or last day (ISO) of the rows that stay when it differs", body: ["filters?"], codes: [200, 400, 404, 422, 429, 502, 504, ...err] },
  },
  "/api/v1/dashboards/{id}/widgets/{widgetId}/export": {
    post: {
      summary: "Download the rows of a widget's query under the dashboard filters, read-only, as a file: format=csv (UTF-8 with a byte-order mark, comma, CRLF, a text that starts with = + - @ tab or CR gets a leading quote) or format=xlsx (sheets Data and About, text is never a formula); the answer is a file, not JSON, with Content-Disposition, X-Paneloom-Rows and X-Paneloom-Truncated (true when QUERY_MAX_ROWS cut the result; the file name then ends in -truncated); 422 not_exportable for a Filter widget; a viewer may export; limited by RATE_LIMIT_EXPORT and shares the run slots and the source budget",
      query: ["format"], body: ["filters?"], file: true, codes: [200, 400, 404, 422, 429, 502, 504, ...err],
    },
  },
  "/api/v1/dashboards/{id}/widgets/{widgetId}/copy": {
    post: { summary: "Text for another AI tool ({ forAi, sql, parts }: parts holds the same text in pieces, with the source name and schema lines apart) and the SQL with parameters filled in; compiles the query, runs nothing; takes the same optional filters", body: ["filters?"], codes: [200, 400, 404, 422, 502, ...err] },
  },
  "/api/v1/dashboards/{id}/widgets/{widgetId}/choices": {
    get: { summary: "Who pinned each pinned field of a widget (you and the label, never an id)", codes: [200, 404, ...err] },
  },
  "/api/v1/dashboards/{id}/widgets/{widgetId}/edit": {
    post: { summary: "Edit one widget with the model; pinned fields are kept and listed in restored", body: ["instruction", "priorClarifications?"], codes: [200, 400, 404, 413, 415, 502, ...err] },
  },
  "/api/v1/dashboards/{id}/chat": {
    get: { summary: "The conversation of a dashboard (up to 500 messages, oldest first) and the current version; the detail of a propose_merge message is read now: groups decided by a rule or kept record (elsewhere: true when another dashboard made the rule), open, and others on an open finding (other dashboards of the source that read the column); the detail of a question (clarify) has its options and, when they keep different rows, coverage: per option its rows, the total of the table, mixed for an option with no filter, from and until when it covers a shorter span of dates; coverageYears when the dates of the table cross a year", codes: [200, 404, ...err] },
    post: {
      summary: "Send a message: the model changes the dashboard (a new version), asks a question, answers in words or proposes to remove widgets (outcome changes, clarify, message, propose_remove); widgetId limits it to one widget; 409 version_changed when baseVersion is not current",
      body: ["message", "baseVersion", "widgetId?"], codes: [200, 400, 404, 409, 413, 415, 502, ...err],
    },
  },
  "/api/v1/sources/{id}/value-rules": { get: { summary: "The value rules of a source that merge spellings of a text column (viewer too, who can use the source): { rules: [{ id, table, column, name, values: [{ value, rows }], active, actor, renamed, renamedBy, dashboards, createdAt }] }; renamed is true when name is not one of the spellings, renamedBy { id, kind, label } or null; dashboards counts the dashboards of the source that read the column, those the caller cannot see included; rows is from a bounded read of the column, 0 when not found; active is false when the column is gone; canUndo is true for a rule with a page merge to undo, and then merged lists what was brought together: [{ values: [{ value, rows }] }]", codes: [200, 404, ...err] } },
  "/api/v1/sources/{id}/value-rules/{ruleId}": {
    patch: { summary: "Editor: rename a rule (name: 1 to 100 characters, trimmed, no control character); answers the rule; one Activity row of kind settings; 409 name_taken for a name another rule of the column has or a raw value outside the rule (case and spaces ignored); 422 source_unreachable, column_too_large or column_hidden when the values cannot be read", body: ["name"], codes: [200, 400, 403, 404, 409, 413, 415, 422, ...err] },
    delete: { summary: "Editor: remove a rule; the widgets change on their next run, no dashboard version; one Activity row of kind settings", codes: [204, 403, 404, ...err] },
  },
  "/api/v1/sources/{id}/value-rules/{ruleId}/merge-options": { get: { summary: "Editor: what a rule can be merged with: { options: [{ ruleId?, value?, name, values: [{ value, rows }] }], dashboards }, every other rule of the column (ruleId) and every raw value no rule holds (value), largest first; dashboards counts the dashboards of the source that read the column; 422 source_unreachable, column_too_large or column_hidden", codes: [200, 403, 404, 422, ...err] } },
  "/api/v1/sources/{id}/value-rules/{ruleId}/merge": { post: { summary: "Editor: merge values into this rule (with: a list of { ruleId } or { value }; name) and answer the rule; the other rules are deleted; no dashboard version; one Activity row of kind settings; 409 name_taken as a rename, 409 finding_decided for an option that is gone, 422 limit_reached over 100 spellings", body: ["with", "name"], codes: [200, 400, 403, 404, 409, 413, 415, 422, ...err] } },
  "/api/v1/sources/{id}/value-rules/{ruleId}/unmerge": { post: { summary: "Editor: undo the latest merge of the rule and answer it; the rules are as before the merge; one Activity row of kind settings; 409 nothing_to_undo, 422 limit_reached", codes: [200, 403, 404, 409, 422, ...err] } },
  "/api/v1/dashboards/{id}/chat/finding": {
    post: {
      summary: "Editor: pick on a finding of the chat (a message of outcome propose_merge): merge (creates the rules and a dashboard version of reason merge), keep (a kept record, no version) or add (new spellings join a rule); groups are indexes of the finding (default all pending), names a name by index; the answer is composed by the code, no model is called; 409 finding_decided for a group already decided (by this finding, or by a rule or kept record made elsewhere) and for a finding from before a source change; the detail of a finding carries open, others and elsewhere; a changed name is checked as a rename (409 name_taken at /names/<index>, the same 422 codes); a merge whose name a rule already has adds to that rule",
      body: ["messageId", "action", "groups?", "names?"], codes: [200, 400, 403, 404, 409, 413, 415, 422, ...err],
    },
  },
  "/api/v1/sources/{id}/row-rules": { get: { summary: "The excluded rows of a source (viewer too, who can use the source): { rules: [{ id, table, column, test, value, active, actor, createdAt, rows, dashboards }] }; rows is what the rule drops now, null when it cannot be read; value is null for a hidden column; dashboards counts the dashboards of the source that read the table", codes: [200, 404, ...err] } },
  "/api/v1/sources/{id}/row-rules/{ruleId}": { delete: { summary: "Editor: include the rows again (removes the rule); no dashboard version; one Activity row of kind settings", codes: [204, 403, 404, ...err] } },
  "/api/v1/dashboards/{id}/chat/rows": {
    post: {
      summary: "Editor: pick on a row finding of the chat (a message of outcome propose_rows): keep (stops the question, no version) or leave_out (the rows are skipped by every query of the table, a dashboard version of reason merge); no model is called; 409 finding_decided for a finding already decided",
      body: ["messageId", "action"], codes: [200, 400, 403, 404, 409, 413, 415, 422, ...err],
    },
  },
  "/api/v1/dashboards/{id}/chat/rows/{messageId}": { get: { summary: "Editor: the rows of a row finding, { total, columns, rows }: at most 20 rows and 8 columns, the finding's column first, hidden columns left out, values as stored; nothing is stored", codes: [200, 400, 403, 404, 422, ...err] } },
  "/api/v1/sources/{id}/suggestions": { get: { summary: "What to ask for on an empty dashboard, `{ suggestions: [{ text, type }] }` built from the column names of the source (no model call); `?all=true` gives every idea of every table", codes: [200, 400, 404, 502, ...err] } },
  "/api/v1/generate": {
    post: { summary: "Generate a dashboard from a request", body: ["sourceId", "request", "priorClarifications?"], codes: [200, 400, 404, 413, 415, 502, ...err] },
  },
  "/api/v1/dashboards/{id}/grants": {
    get: { summary: "Editor with manage on the dashboard: { mode, owner: { principal: { kind, id, label }, role, effectiveLevel, limit?, self? } | null, grants: [{ id, principal: { kind, id, label }, level, effectiveLevel, limit?, self?, createdAt, createdBy: { label } }] }; effectiveLevel is the level after the role ceiling, null when the grant gives nothing; limit (role, unknown_role or inactive) says why it differs from level and is absent otherwise; self is true on the caller's own grant (a group they are in too) and on owner when the caller owns it, absent otherwise, never in the POST answer", codes: [200, 403, 404, ...err] },
    post: { summary: "Editor with manage: grant principal { kind user, group or token, id } the level view, edit or manage; 201, or 200 when it changed the principal's existing grant; 403 for one's own grant or a level above one's own", body: ["principal", "level"], codes: [200, 201, 400, 403, 404, 413, 415, ...err] },
  },
  "/api/v1/dashboards/{id}/grants/{grantId}": { delete: { summary: "Editor with manage: revoke a grant; 404 grant_not_found for a grant of another dashboard, 403 for one's own grant or the owner's", codes: [204, 403, 404, ...err] } },
  "/api/v1/sources/{id}/grants": {
    get: { summary: "Admin: { mode, grants } of a source; a grant carries self: true when it is the caller's own (a group they are in too), absent otherwise", codes: [200, 403, 404, ...err] },
    post: { summary: "Admin: grant principal { kind user, group or token, id } the level use; 201, or 200 when it changed an existing grant", body: ["principal", "level"], codes: [200, 201, 400, 403, 404, 413, 415, ...err] },
  },
  "/api/v1/sources/{id}/grants/{grantId}": { delete: { summary: "Admin: revoke a source grant; 404 grant_not_found for a grant of another source", codes: [204, 403, 404, ...err] } },
  "/api/v1/dashboards/{id}/access": {
    patch: { summary: "Editor with manage: set the dashboard open or restricted, answers the dashboard view; 409 source_restricted for open on a restricted source (an admin too); the body is { mode } and nothing else", body: ["mode"], codes: [200, 400, 403, 404, 409, 413, 415, ...err] },
  },
  "/api/v1/sources/{id}/access": {
    patch: { summary: "Admin: set the source open or restricted; restricted is 409 dashboards_open with { dashboards: [{ id, title, jobs }], jobs } while a dashboard of it is open, unless restrictDashboards is true, which restricts them in the same transaction (one audit entry each)", body: ["mode", "restrictDashboards?"], codes: [200, 400, 403, 404, 409, 413, 415, ...err] },
  },
  "/api/v1/people": { get: { summary: "Editor: people who signed in, as { people: [{ id, label, role }] } (at most 20, label contains q; role is viewer, editor, admin or null; never an email address)", query: ["q?"], codes: [200, 400, 403, ...err] } },
  "/api/v1/runs": { get: { summary: "Read the audit log; an entry has reason (budget_exceeded or query_rejected) when its status is rejected, and widgetTitle (the widget's title in the dashboard's current version) when its widget still exists; an entry with sql also has copySql, the query with its parameters filled in as literals (read only, computed on read, not stored)", query: ["limit?", "before?", "dashboardId?", "sourceId?", "kind?"], codes: [200, 400, ...err] } },
  "/api/v1/openapi.json": { get: { summary: "This document", codes: [200] } },
};

const FILE_RESPONSE = {
  description: "Success: the file",
  headers: {
    "Content-Disposition": { schema: { type: "string" }, description: 'attachment; filename="<ascii>"; filename*=UTF-8\'\'<percent-encoded>' },
    "X-Paneloom-Rows": { schema: { type: "string" }, description: "The data rows written" },
    "X-Paneloom-Truncated": { schema: { type: "string", enum: ["true", "false"] }, description: "true when the row cap cut the result" },
  },
  content: { "text/csv": { schema: { type: "string", format: "binary" } }, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": { schema: { type: "string", format: "binary" } } },
};

export function openapi(version: string): object {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const [path, methods] of Object.entries(operations)) {
    paths[path] = {};
    for (const [method, op] of Object.entries(methods)) {
      const parameters = [
        ...[...path.matchAll(/\{(\w+)\}/g)].map((m) => ({ name: m[1], in: "path", required: true, schema: { type: "string" } })),
        ...(op.query ?? []).map((q) => ({ name: q.replace("?", ""), in: "query", required: !q.endsWith("?"), schema: { type: "string" } })),
      ];
      paths[path][method] = {
        summary: op.summary,
        ...(path === "/api/v1/openapi.json" ? { security: [] } : { security: [{ bearerAuth: [] }] }),
        ...(parameters.length ? { parameters } : {}),
        ...(op.csv
          ? { requestBody: { required: true, content: { "text/csv": { schema: { type: "string", format: "binary" } }, "text/tab-separated-values": { schema: { type: "string", format: "binary" } } } } }
          : op.body
            ? {
                requestBody: {
                  required: true,
                  content: {
                    "application/json": {
                      schema: {
                        type: "object",
                        additionalProperties: false,
                        required: op.body.filter((k) => !k.endsWith("?")),
                        properties: Object.fromEntries(op.body.map((k) => [k.replace("?", ""), {}])),
                      },
                    },
                  },
                },
              }
            : {}),
        responses: {
          ...Object.fromEntries(op.codes.map((c) => [String(c), op.file && c === 200 ? FILE_RESPONSE : { description: c < 300 ? "Success" : op.csv && c === 422 ? "Error, body { error: csv_invalid, message, reason (the loader code), row? (1-based, header is 1) }" : "Error, body { error, message?, issues? }" }])),
          ...(path === "/api/v1/openapi.json" ? {} : { "429": { description: "Rate limited or budget spent, body { error, budget? }; header retry-after in seconds" } }),
        },
      };
    }
  }
  return {
    openapi: "3.1.0",
    info: { title: "Paneloom API", version },
    servers: [],
    components: { securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } } },
    paths,
  };
}
