## Decisions

### Designer decisions ([#855](https://github.com/sotream/paneloom/issues/855))

**Decision: a token `layout-page-inset`.** 40 px from 1024 px up, 24 px (`space-6`) from 640 to 1023, 16 px (`space-4`) below 640. `AppNav` uses it on every screen, the canvas too, so the bar never moves between screens. The dashboard canvas itself keeps `space-6`.
Why: the list pages centre a 1200 px page while `AppNav` sits `space-6` from the window edge; the two line up at one window width only, and on a wide screen 24 px presses the content against the edge.
Rejected: none stated.

**Decision: list pages are left-aligned.** Dashboards, Sources, Monitoring, Settings and the source page start at `layout-page-inset` from the left, at most `layout-max-page` (1200) wide, not centred.
Why: the centred page and the bar line up at one window width only.
Rejected: none stated (the centred page is the thing replaced).

**Decision: all text sits on one line.** Borderless rows that have their own 12 px inner padding (table rows of Alerts, Reports, Webhooks and Activity, `SettingsRow`, the tabs) take a -12 px margin, so their text lands on the line and their dividers, hover background and tab indicator stick out 12 px to the left. Bordered things (the View data and Access tokens tables, Select, Notice) put their border on the line.
Why: inside the page, intro text starts at the block edge while table rows, settings rows and tabs add their own 12 px, so the text does not sit on one line. In Figma the -12 px margin is drawn the other way round (the page inset is 28 and the non-bleeding blocks get +12); in code it is a negative margin on the borderless rows and tabs.
Rejected: none stated.

**Decision: a tabbed page is one block.** Monitoring and Settings: the tab bar and the content under it are one block, as wide as its content (the table), at least `layout-max-readable` (720), at most 1200. The line under the tabs spans the block, not the window. Activity has a fill column (Event), so its block is 1200.
Why: with tables that size to content (#854) a window-wide line and a toolbar button line up with nothing.
Rejected: none stated.

**Decision: the tab bar is 48 px and holds the tab's main action.** Tabs with 16 px vertical padding. At the block's right edge: a secondary Button, size m, with a plus icon. Reports "New report", Webhooks "Add webhook", Access tokens "Create token" (no "New alert", see below). It changes with the selected tab.
Why: the toolbar row with one button between the tabs and the table lines up with nothing once tables size to content (#854), and "New dashboard" at the right of `AppNav` stacks over the tab's button as two buttons of the same weight.
Rejected: none stated.

**Decision: no action in the tab bar in five cases.** Alerts, General settings, Data & privacy and Activity; while the list is empty (the EmptyState has the one action); and on Webhooks when webhooks are off on the server.
Why: stated in the issue as the cases with no main action or where the empty state already holds it.
Rejected: none stated.

**Decision: the toolbar row goes away.** An intro text (Webhooks, Access tokens) stays as a block above the table.
Why: the toolbar row with the button lines up with nothing (#854).
Rejected: none stated.

**Decision: narrow screens.** The tabs scroll sideways; the action becomes an icon button with its label as tooltip and accessible name. The narrow-screen frame is not drawn yet; the rule stands.
Why: not stated beyond the rule.
Rejected: none stated.

**Decision: "+ New dashboard" after the section links.** `AppNav`: primary, plus icon, right after the section links; the right side keeps the theme switch and the account.
Why: "New dashboard" at the right of `AppNav` stacks over the tab's button as two buttons of the same weight.
Rejected: none stated.

### Designer answers to the open questions ([#855](https://github.com/sotream/paneloom/issues/855), 2026-12-06)

**Decision: no "New alert".** The Alerts tab has no action in the tab bar, and the `alerts-screens` rule ("no New alert on this page") stays. The tab actions are Reports "New report", Webhooks "Add webhook", Access tokens "Create token".
Why: alerts start from a widget (layout decision of 27 Nov; the Alerts empty state says so). A "New alert" button would need a flow that is not designed: pick a dashboard, then a widget, then the alert form.
Rejected: "New alert" opening a dashboard and widget picker. Maybe after the MVP.

**Decision: "Create token" opens the create dialog** (#528, item 10). No inline form on the tab.
Why: already decided in #528; the button in the tab bar replaces the form.
Rejected: keeping the inline form and moving focus into it.

**Decision: 32 (`space-7`) from the right edge of the last `NavItem` to "New dashboard"**, the same as logo to links.
Why: this is the gap in Figma (AppNav 415:4362). `NavItem` has its own padding, so the visible gap from the label is larger, and that is intended.
Rejected: `space-4`: the button reads as one more section link.

**Decision: "Add source" and the Activity filters stay toolbar rows.** Sources has no tab bar, so "Add source" sits on the right, at the right edge of the card grid. The Activity filters stay on the left above the table.
Why: item 7 removes the toolbar row only where the action has a place to move to (the tab bar). Filters are not an action.
Rejected: "Add source" in `AppNav` (a second global button next to "New dashboard"); filters in the tab bar.

**Decision: the empty state is centred in the block.** On tabbed pages that is the block under the tabs (at least 720). On Dashboards and Sources it is the content area: from the `layout-page-inset` line, at most 1200.
Why: centred to the window, it leaves the line everything else sits on, and on a wide screen it drifts away from the tabs it belongs to.
Rejected: centred in the window.

Design references: token `layout-page-inset`; components `TabBar` 803:10600, `AppNav` 415:4455; frames Reports 472:11058, Alerts 472:10827, Webhooks 472:11343, Access tokens 773:8181 and empty 773:8266, Data & privacy 775:8835, Activity 662:26550, View data 773:9199.

## Engineering decisions

- **Interim token.** `layout-page-inset` is defined in `pending-tokens.css` (the file of #804), `:root` for the narrowest case and two `min-width` media queries (640, 1024), because the export has no responsive modes. A test fails when the export has the token, naming the file. The export is not edited.
- **`Tabs` gets an `action` slot** drawn after the `tablist`, outside it, so the roving tabindex and the arrow keys are unchanged. One element, restyled to an icon button below 640 px by CSS plus a `Tooltip` and `aria-label` that are always present (the label stays the accessible name at every width).
- **The block width** is a CSS rule (`width: fit-content`, `min-width: var(--layout-max-readable)`, `max-width: var(--layout-max-page)`), and `1200` for the Activity tab through a modifier. Table widths themselves belong to #854: if its change is not merged first, the block is 1200 px for every table, and the rule above starts to matter when tables shrink to content.
- **Negative margins** (`margin-inline: calc(-1 * var(--space-3))`) on borderless rows and tabs; the page keeps no horizontal scroll at 640 px and below because the inset is at least 16 px and the bleed is 12 px.
- **Create token** moves into a `Dialog` (designer's decision, #528 item 10): the form's code and validation are reused, only its host changes. Tab-level dialogs already exist on the neighbouring tabs ("Add webhook", the report dialog).
- **Webhooks with an empty list** still shows "Add webhook" in the tab bar: a deliberate interim exception to "no action while the list is empty", because the tab has no `EmptyState` to hold the action until #858 adds one. The Access tokens tab does follow the rule (its empty state holds "Create token", worded as #858: "No access tokens yet", no illustration, primary button).
- **Alerts tab.** No action in the tab bar; `alerts-screens` "no New alert on this page" stands.
- **Sources and Activity.** "Add source" and the Activity filters stay toolbar rows (see the decisions).
- **Related changes.** #854 (table widths) is written separately; the two touch the same CSS rules (`.screen--tabbed`, the row classes), so the implementation of the later one rebases on the earlier. #528 (Access tokens) is not changed in content, only its place in the layout.
