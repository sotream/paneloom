## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation

- [ ] 2.1 Design system: `VersionRow` text up to two lines with "…", row 44 px for one line and 64 px for two (12 px padding above and below in both), meta and right area on the first line, the full text in the tooltip when cut; stories (one line, two lines, cut, long name) in both themes; the `list` dialog at 375 px.
- [ ] 2.2 Design system: `Tooltip` wraps a long text (max 240 px, min 24 px high, long words break) and stays in the viewport; a story with a long text.
- [ ] 2.3 Design system: `Tooltip` does not open on focus that script moved; `Dialog` marks its focus on open and the focus it returns on close; hover and Tab unchanged. Unit checks: dialog opens (no "Close" tooltip), dialog closes (no tooltip on the opener), Tab to a button (tooltip), hover (tooltip after 500 ms).
- [ ] 2.4 Design system: the "Collapse Ask AI" button has no fill at rest although `aria-expanded="true"`; hover and pressed unchanged; "Open Ask AI" and the alert bell keep theirs.
- [ ] 2.5 Frontend: the History list and Version history show the request without the `Change this: "…". Instead: ` prefix (one helper for both); a request without the prefix is shown whole; the stored request and the AI prompt are unchanged.
- [ ] 2.6 Docs: `docs/ui.md`, `docs/design-system.md`, `CHANGELOG.md`.
- [ ] 2.7 Run `pnpm -r typecheck`, lint, unit tests, and the storybook build with its a11y and layout runs (`A11Y_BROWSER` set).

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 Black-box suite from the delta specs: two-line rows, meta and "Restore" on the first line, the tooltip with the full text, wrapping tooltips at four widths and both themes, no tooltip on dialog open and close, Tab and hover still open it, the prefix gone in History and Version history, "Collapse Ask AI" with no fill at rest. Run with `A11Y_BROWSER` set and look for orphaned `cli.js serve` processes afterwards.

## 4. Cleanup

- [ ] 4.1 Remove the worktree and the branch after the merge.
