# sources-screen Specification

## Purpose
TBD - created by archiving change source-currency. Update Purpose after archive.

## Requirements

### Requirement: An admin sets a source's currency

The add-source form (PostgreSQL and CSV) SHALL have an optional select labelled "Show money values in", and each source card SHALL show its currency in its meta line for everyone. An admin SHALL change it from "Currency" in the card's ⋯ menu, which opens a dialog titled "Currency of <name>" with the select (labelled "Show money values in"), the help line and the buttons "Save" and "Cancel"; "Save" saves with `PATCH /sources/:id`. The options SHALL be "None" and every code of `Intl.supportedValuesOf("currency")` as `<code> · <name>` with the name from `Intl.DisplayNames` in English, and the help line SHALL read "Formatting only, nothing is converted. You can change it later." A failed save SHALL keep the old value and show the generic error in the dialog, which stays open.

#### Scenario: Add with a currency

- **WHEN** an admin adds a source and chooses "USD · US Dollar"
- **THEN** the create request carries `currency` "USD"

#### Scenario: Change in the menu

- **WHEN** an admin chooses Currency in a card's menu, selects "EUR · Euro" and presses Save
- **THEN** one `PATCH` carries `{ currency: "EUR" }`, the dialog closes and the card's first meta line shows EUR

#### Scenario: Change at once

- **WHEN** an admin changes the select in the Currency dialog from "None" to "EUR · Euro"
- **THEN** no request is sent until the admin presses Save, and Save sends one `PATCH` with `{ currency: "EUR" }`

#### Scenario: Cancel

- **WHEN** the admin cancels the dialog
- **THEN** no request is sent and the currency is unchanged

#### Scenario: A viewer

- **WHEN** a person who is not an admin opens Sources
- **THEN** the currency is part of the card's meta text and there is no menu or select
