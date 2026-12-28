## 1. Texts

- [ ] 1.1 `packages/backend/src/api/value-rules.ts`: `ruleAudit.removed(column, source, n)` writes "Value rule removed (<n> spellings) in “<column>” (<source>)" ("1 spelling"); the DELETE route passes `rule.values.length`. Update the backend tests that expect the old text.
- [ ] 1.2 `packages/frontend/src/activity-texts.ts`: `eventTitle` also takes `text` and returns "Source added" for a `settings` entry with `sourceId` whose text starts "Added source "; `detailText` returns the type alone for it. Update its unit tests; add the case of the new removal text.

## 2. Table

- [ ] 2.1 `packages/design-system/src/styles/activity.css` and `ActivityRow.tsx`: fixed columns (Time 56, By 128, Where 176, Status 112, Took 64, chevron 52, Event the rest), min width 828 px, frame 960 px; two-line clamp and `title` on By, Where, Status; chevron cell and its header sticky at the right. Update the comments at the top of the file and in `alerts.css`.
- [ ] 2.2 `packages/design-system/src/styles/alerts.css`: `.pl-jobs__menu` (header cell included) sticky at the right with the row's background.
- [ ] 2.3 `packages/storybook/layout`: check at 1440 px (no sideways scroll, chevron inside the frame, columns unchanged after adding a longer row) and at 700 px (chevron and ⋯ visible with the table at scroll 0).

## 3. Check

- [ ] 3.1 `docs/ui.md` "Activity". Run the `verify` skill, including the tester suites for Activity, Alerts and Reports.
