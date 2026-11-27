## Context

Issue #744 (designer) and the Figma screens it names: "Dashboards · Light / Dark · 1440", "Sources · Light / Dark · 1440", "Alerts · Light / Dark", "Reports · Light", "Monitoring · Alerts empty · Light / Dark", "Settings · Webhooks". Today `Screen` in `src/ui` always draws a `PageHeader` with a visible `h1`, and the Alerts page passes "New report" as a page action even when the Reports tab is empty.

## Decisions

1. **The hidden `h1` stays an `h1`.** `Screen` gets a mode for list pages that renders the `h1` with the existing visually hidden class (`pl-sr`, already used by the draft dashboard) and no visible header. Focus after a navigation stays as "Page header" says. The `app-shell` landmark rule (one `main`, one `h1`) holds.
2. **The toolbar row holds something or does not exist.** If a toolbar row would be empty (Dashboards, the Alerts tab, Sources for an editor or a viewer), it is not drawn and the content starts 32 px under the top bar or tab bar. This is how we read "only when the list is not empty" together with "No button on the Alerts tab".
3. **Monitoring is a label, not a route.** Only the visible label and the hidden `h1` change. `#/alerts`, `#/alerts/reports`, `AppNav showAlerts` and the component names stay. Other requirements that say "the Alerts item" or "the Alerts page" keep their text; "The Alerts section" says they mean the Monitoring item and page. That keeps this delta small.
4. **Settings waits.** The designer left open how Settings is named without a title. We do not invent a label. Settings keeps its page header and tab placement, so this change does not touch `settings-screen` or the Webhooks and Access tokens tabs. A follow-up delta moves Settings to the tab bar and the toolbar row once she answers.
5. **The tab bar is the existing `Tabs`.** No new component. The bottom line of the tab list is stretched to the window width with the tabs inside the 1200 px page container (a full-width wrapper with the line, and the container inside it).

## Risks

- Tests that look up the visible title by text ("Alerts", "Sources") change to the hidden `h1` by role. The tester suites that read `getByRole("heading", { level: 1 })` keep passing.
