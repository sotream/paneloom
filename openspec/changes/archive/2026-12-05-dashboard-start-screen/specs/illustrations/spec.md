## MODIFIED Requirements

### Requirement: Where each illustration goes

The app SHALL show these illustrations:

| Where | Illustration |
| --- | --- |
| Dashboards, empty, the person can create (editor, admin, with a source) | `paneloom-01` |
| Dashboards, empty, no source yet (admin and editor) | `paneloom-02` |
| Dashboards, empty, viewer | `paneloom-03` |
| Sources, empty, admin | `paneloom-04` |
| Sources, empty, no access (editor, viewer) | `paneloom-02` |
| Monitoring → Alerts, empty | `paneloom-05` |
| Monitoring → Reports, empty | `paneloom-06` |
| The start screen of a dashboard, the data step and the describe step (`dashboard-start-screen`) | `paneloom-07`, smaller than 720 × 320, as in Figma 747:27074 |
| The canvas of "Start from an idea" (no widget, a conversation) | `paneloom-07` |
| The canvas of an empty dashboard for a person who cannot send ("This dashboard is empty.") | `paneloom-07` |

A screen SHALL show one illustration at most. The Ask AI panel SHALL show none: `paneloom-08` is not shown anywhere in the app (the file and the `Illustration` name stay, for a later place). On a canvas the illustration SHALL be centred above its text, `space-6` (24 px) above it.

#### Scenario: Each place

- **WHEN** each place of the table is shown in its empty state
- **THEN** it shows the illustration of its row, and no other picture

#### Scenario: The canvas and the panel together

- **GIVEN** an editor on a dashboard with no widget and a conversation, the Ask AI panel open
- **WHEN** the page is shown
- **THEN** the canvas shows `paneloom-07`, the panel shows no illustration, and the document holds one illustration and no duplicate `id`
