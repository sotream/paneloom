## ADDED Requirements

### Requirement: The dashboard card's menu

The ⋯ menu of a card on the Dashboards page SHALL hold, in order, Rename and Duplicate (for `editor` and `admin` only), Copy link, and for them a divider and Delete dashboard (danger tone, last). Rename SHALL edit the title in place on the card (Enter saves, Escape or leaving the field cancels, focus returns to the title's link) and save a new version with `PUT /api/v1/dashboards/:id` on the version just read; Duplicate SHALL store a copy with `POST /api/v1/dashboards` on the same source, titled "<title> (copy)" (cut to the title limit), and open it. No new route is used; they are the calls of the dashboard page's menu.

#### Scenario: Rename on the card

- **WHEN** an editor chooses Rename on a card, types "Sales" and presses Enter
- **THEN** one `PUT` carries the dashboard with the title "Sales" and the card shows "Sales"

#### Scenario: Duplicate on the card

- **WHEN** an editor chooses Duplicate on the card "CRM overview"
- **THEN** one `POST` stores "CRM overview (copy)" and the new dashboard opens

#### Scenario: A viewer

- **WHEN** a viewer opens the menu of a card
- **THEN** it holds Copy link only
