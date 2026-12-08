## Context

Issue #931 (https://github.com/sotream/paneloom/issues/931). Today the dashboard dialog says "The dashboard and its version history will be deleted. This can’t be undone." (`dialog-notice`, "The danger dialog"; code in `Dashboards.tsx` and `dashboard-header.tsx`). The source dialog is in `source-delete-cascade`, "Deletion dialog"; its job sentence was left to the designer ("the dialog text that names the jobs is for the designer (pending)"). The backend already deletes the jobs through the foreign key `ON DELETE CASCADE`, and the audit text of a dashboard delete already counts them.

## Decisions

### Her decisions (issue #931)

- **Decision:**
  1. Dashboard: "The dashboard, its version history, 2 alerts and 1 report will be deleted. This can’t be undone."
  2. Source, after the list of dashboards: "Their 2 alerts and 1 report will be deleted too."
  3. A count of zero is left out. With no alerts or reports, or if the counts can't be loaded, the text stays as today.
- **Why:** People could stop getting notifications without knowing why.
- **Rejected:** Listing every alert by name: too long for a dialog.

### Her decision (issue #931, answer to the questions)

1. **Decision:** load the counts when the ⋯ menu opens, and wait at most 500 ms after the click on Delete.
   **Why:** if nothing happens after a click, people click again.
   **Rejected:** waiting up to 2 s.
2. Yes (only alerts or only reports: "its version history and 2 alerts"; zero left out).

### Engineering decisions

- **Access: no leak, no product question.** Who may delete a dashboard (`edit`) is exactly who may list its jobs (`visibleJobs` needs `edit` on the dashboard); the source delete is admin only, and an admin sees every job. So the count is of jobs the person could already list, never more. The new routes use the checks of the delete (`edit` on the dashboard; `admin` for the source) and count with the predicate of `GET /alerts` and `GET /reports`. Anyone below that gets the answer the delete would give.
- **A route for counts, not the lists.** `GET /alerts` has no total and pages at 200; counting by paging is wrong above 200 and wasteful. Two small read-only routes count in SQL. Rejected: a `total` on the lists (changes a contract the Monitoring page uses); counting on the client.
- **Plural forms:** "1 alert", "2 alerts", "1 report", "2 reports". Dashboard: "its version history, 2 alerts and 1 report"; with one kind: "its version history and 2 alerts". Source: "Their 2 alerts and 1 report", "Their 2 alerts", "Their 1 report".
- **The dialog does not jump.** The counts are read when the ⋯ menu opens (the card menu on the Dashboards page, the page menu on the dashboard page, the source row menu), so they are usually there at the click. After the click on Delete the dialog waits for them at most 500 ms. If they have not arrived by then the dialog opens with today’s text and keeps it: a count that arrives later is dropped, so the text is written once and never swaps. Deleting never waits for the counts and never fails because of them. This replaces my first default (open when settled, up to 2 s), which she rejected.
- **Counts are information, not a guard.** The `dashboards=N` check of the source delete is unchanged; jobs added after the dialog opened are deleted too and the text may be a count behind.

## Risks / Trade-offs

- A job created between the read and the confirm is deleted without being counted. Accepted: the text is a notice; the check stays on dashboards.
- On a slow store the dialog opens with today’s text and without the counts, though the dashboard has alerts. Accepted: she chose a quick open over a complete text.
