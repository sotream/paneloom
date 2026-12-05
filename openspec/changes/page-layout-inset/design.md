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

**Decision: the tab bar is 48 px and holds the tab's main action.** Tabs with 16 px vertical padding. At the block's right edge: a secondary Button, size m, with a plus icon. Alerts "New alert", Reports "New report", Webhooks "Add webhook", Access tokens "Create token". It changes with the selected tab.
Why: the toolbar row with one button between the tabs and the table lines up with nothing once tables size to content (#854), and "New dashboard" at the right of `AppNav` stacks over the tab's button as two buttons of the same weight.
Rejected: none stated.

**Decision: no action in the tab bar in four cases.** General settings, Data & privacy and Activity; while the list is empty (the EmptyState has the one action); and on Webhooks when webhooks are off on the server.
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

Design references: token `layout-page-inset`; components `TabBar` 803:10600, `AppNav` 415:4455; frames Reports 472:11058, Alerts 472:10827, Webhooks 472:11343, Access tokens 773:8181 and empty 773:8266, Data & privacy 775:8835, Activity 662:26550, View data 773:9199.

## Engineering decisions

- **Interim token.** `layout-page-inset` is defined in `pending-tokens.css` (the file of #804), `:root` for the narrowest case and two `min-width` media queries (640, 1024), because the export has no responsive modes. A test fails when the export has the token, naming the file. The export is not edited.
- **`Tabs` gets an `action` slot** drawn after the `tablist`, outside it, so the roving tabindex and the arrow keys are unchanged. One element, restyled to an icon button below 640 px by CSS plus a `Tooltip` and `aria-label` that are always present (the label stays the accessible name at every width).
- **The block width** is a CSS rule (`width: fit-content`, `min-width: var(--layout-max-readable)`, `max-width: var(--layout-max-page)`), and `1200` for the Activity tab through a modifier. Table widths themselves belong to #854: if its change is not merged first, the block is 1200 px for every table, and the rule above starts to matter when tables shrink to content.
- **Negative margins** (`margin-inline: calc(-1 * var(--space-3))`) on borderless rows and tabs; the page keeps no horizontal scroll at 640 px and below because the inset is at least 16 px and the bleed is 12 px.
- **Create token** moves into a `Dialog` (assumption, see the open questions): the form's code and validation are reused, only its host changes. Tab-level dialogs already exist on the neighbouring tabs ("Add webhook", the report dialog).
- **Alerts tab.** "New alert" is drawn but no flow starts an alert outside a dashboard, and `alerts-screens` says there is no "New alert" on the page. The spec reserves the slot and keeps the tab without an action until the designer answers.
- **Sources.** The toolbar row of Sources ("Add source", admin) is not a tab action and is not mentioned in #855; it stays as it is, left-aligned with the page. The Activity filters are a toolbar row too and stay.
- **Related changes.** #854 (table widths) is written separately; the two touch the same CSS rules (`.screen--tabbed`, the row classes), so the implementation of the later one rebases on the earlier. #528 (Access tokens) is not changed in content, only its place in the layout.

## Open questions for the designer

1. Alerts "New alert": what does it open (a dashboard and widget picker, then the alert form?), and does `alerts-screens` "no New alert on this page" stand?
2. Access tokens "Create token": is the form a dialog (the spec assumes it), or does the tab keep the inline form and the action focuses it?
3. The gap between the last section link and "New dashboard" in `AppNav` (the spec says `space-4`).
4. Sources "Add source" (a menu button in a toolbar row) and the Activity filters (a toolbar row): do they stay as toolbar rows?
5. The empty state is centred today: in a left-aligned page, is it centred in the block or in the page content?
