## Context

Issue: [#932 Privacy: who changed what, and "this server"](https://github.com/sotream/paneloom/issues/932) (the designer). Her text is the authority.

How it is today (read from the code): the audit log (`audit` table, `insertAudit` in `api/access.ts`) holds an entry per query, generation, export, job change, notification and access change; `GET /api/v1/runs` is `admin` only and the Activity tab is shown to admins only (`activity-log`). The privacy switches and the hidden columns go through `PUT /api/v1/settings` (`api/sources.ts`), which writes no audit entry; neither do source creation (`POST /sources`, `/sources/csv`) nor token creation and revocation (`api/tokens.ts`, which only logs the token id and the actor). The words "this machine" appear in the Data & privacy intro line for a local model and in the help of the Sample values row (`settings-screen`, `Settings.tsx`); `docs/install.md` also says "on this machine" but that is not Data & privacy and stays.

## Decisions

**Decision (designer, #932, 1): Activity also records: changes in Data & privacy and hidden columns (which setting, on or off); adding a source; creating and revoking an access token (name and role, never the value).**
**Why: if someone starts sending sample values to a remote model, an admin should see who did it and when.**
**Rejected: recording only privacy changes: new sources and tokens also change who can reach the data.**

**Decision (designer, #932, 2): in Data & privacy, "this machine" becomes "this server" in every text.**
**Why: "this machine" reads as the person's own computer, but it is the server Paneloom runs on.**

## Engineering decisions

1. **One new kind `settings`, tokens in the existing `access`.** A token decides who can reach the data, which is what `access` already records (`audit-log` "Changes of access are recorded"); privacy switches, hidden columns and a new source are configuration, with no kind of their own yet. One kind needs one migration (the `audit_kind_check` rebuild, as 0017 did for `access`). Alternatives: a kind for each (more filter options for a short list); `access` for everything (its words and texts are about grants).
2. **Texts name the setting by its Data & privacy label** ("Sample values: on"), the hidden column entry as the admin wrote it, a source by name and type, a token by name and role. Nothing else: no host, user, password, URL, file name, token value, hash or id (the existing rule of "What is recorded").
3. **One entry per change, only when the stored value changed**, in the same transaction as the change, like `access` entries; a switch sent with its current value (the stale-tab case of `sources-api`) writes nothing, a failed call writes nothing.
4. **Visibility is unchanged:** `GET /api/v1/runs` and the Activity tab stay `admin` only. The new entries hold no secret, the Activity details show the same fields.
5. **"This server" is literal for the local-model intro line**; the remote text ("a remote service at <target>") is unchanged because it names the target.
6. **Owner decision (7 Dec 2026): approved as specified.** The new `settings` kind with its migration, tokens under `access` without the value, and hidden-column names (no values) in the admin-only audit text. No open owner flags remain.
7. **No backfill:** changes made before this change are not in the log.

## Designer answers (2026-12-07, #932)

1. One kind (`settings`): yes.
2. Showing the column name is fine. Texts "Column email hidden" and "Column email no longer hidden". Why: "Hidden column email: on" can be read both ways.
3. Yes, with the type as people know it: "Added source Shop (PostgreSQL)".
