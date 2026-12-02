## Context

Issue #744, the designer's answer of 1 Dec. `list-page-layout` (archived) added the list mode of `Screen` in `src/ui`: a visually hidden `h1`, a full-width tab bar with the tabs in the 1200 px container, and an optional toolbar row. Monitoring uses it. Settings still draws `PageHeader` "Settings" with `Tabs` inside the content.

## Decisions

1. **Reuse the list mode of `Screen`.** Settings passes its tabs to the `tabs` slot, as Monitoring does. No new component and no new CSS.
2. **The route keeps its id.** Only the label changes to "General settings". `#/settings/general`, the redirect of `#/settings` and the old links stay.
3. **Tab content is not moved.** The designer named the header and the tabs only. The Webhooks tab keeps "Add webhook" where `settings-screen` "The Webhooks tab" puts it, and no Settings tab gets a toolbar row from this change. The Activity tab (`settings-activity-log`) has its own toolbar row.
4. **32 px under the tab bar.** Every Settings tab shows content (a form or a table), so its first row is `space-7` under the tab bar, like a Monitoring tab with a list.
