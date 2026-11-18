## ADDED Requirements

### Requirement: The panel as drawn

The expanded panel SHALL have a header 48 px high with "Ask AI" in `title` at the left and the collapse button at the right (`space-4` before the title, `space-3` after the button), under a 1 px `border-default` line. The composer SHALL have `space-4` around it and `space-3` above, a 1 px `border-default` line above it, the message box 72 px high when empty (it grows to 8 lines as before), the placeholder in `text-subtle` and the typed text in `body` (13/20). Under the box it SHALL show two lines in `label`: "Source: <name>" (the name in `text-muted`) and the visibility note "Visible to everyone with access to this dashboard." in `text-subtle`, as separate lines. The collapsed panel SHALL be a 48 px strip with one button (the `sparkles` icon, "Open Ask AI") at its top and, when an answer arrived while it was collapsed, an 8 px `accent-fill` dot at that button's top right corner. The measures 340 and 48 stay the designer's measures with no token.

#### Scenario: The composer

- **WHEN** the panel of a dashboard with a source "Sales CRM" is open
- **THEN** below the box a line reads "Source: Sales CRM" and another "Visible to everyone with access to this dashboard."

#### Scenario: Unread

- **WHEN** an answer arrives while the panel is collapsed
- **THEN** an 8 px dot shows at the top right corner of the "Open Ask AI" button, and it goes when the panel is opened

### Requirement: The empty panel

The panel of a dashboard that has never had a message and has no widget SHALL show, in the conversation area, the heading "Describe the dashboard you want" in `heading` (pending the token export) and one line in `body` and `text-muted`: "Say what you want to see, in your own words. Paneloom picks the widgets and shows the query behind every number." The composer SHALL then show, above the box, the label "Data source" in `label` and `text-muted` and the source select (the form select; the Combobox of the designer's later drawing is not part of this requirement), then the box with the placeholder "Describe the dashboard you want", and the visibility note. The suggestions of "Suggestions come from numeric columns" SHALL stay in the panel under the line as buttons that fill the message box. The line SHALL NOT mention ideas on the canvas while the suggestions are in the panel.

#### Scenario: A new dashboard

- **WHEN** an editor opens `#/dashboards/new` and the empty dashboard exists
- **THEN** the panel shows the heading, the line, then in the composer "Data source" with the select, the box and the note, with the suggestions under the line

#### Scenario: After the first message

- **WHEN** the person sends a message
- **THEN** the empty content gives way to the conversation and the composer shows "Source: <name>" and the note, as in "The panel as drawn"
