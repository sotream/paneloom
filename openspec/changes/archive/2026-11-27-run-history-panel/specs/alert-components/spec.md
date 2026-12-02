## ADDED Requirements

### Requirement: RunRow, RunTag and RunGroup

`@paneloom/design-system` SHALL export `RunRow`, `RunTag`, `RunGroup` and `RunHistoryPanel` (Figma "Run history & Activity — screens"). `RunTag` is a chip with the shape of `JobState` with no mark, and the words "Run now", "Skipped", "No data" or "Partial". `RunRow` takes the time, the status (a `JobState` or a `RunTag`), an optional change ("OK → Triggered"), the value line, the note line, the channels with a failed flag each (`mail`, `webhook`), whether it is open, and the details. The time is in tabular figures, the value line in `label` / `text-default`, the note in `label` / `text-subtle`, the icons 16 px `icon-muted` or `status-error`, and the chevron a 28 px `IconButton` whose `aria-expanded` follows the details. `RunGroup` takes the time, the line and its rows, and is a disclosure button with `aria-expanded`. `RunHistoryPanel` takes the title, the subtitle, the summary, the list, the caption, the "Load older runs" action and `onClose`. The app passes every text; the components hold no copy except "Close".

#### Scenario: Not colour only

- **WHEN** a `RunRow` with a failed webhook delivery is rendered in light and dark
- **THEN** the failure is also said in the note text, the icon is `aria-hidden`, and the axe check passes

#### Scenario: Disclosure

- **WHEN** a `RunGroup` and a `RunRow` chevron are activated by keyboard
- **THEN** each toggles its content and its `aria-expanded`
