# asked-filters Specification

## Purpose
Which filters of a widget a person asked for in their own words, decided by code from the messages and the query. When code cannot tell, the filter counts as unasked, because a note too many is true and a missing one is silent.

## Requirements

### Requirement: Filters are marked after every model answer

After a model answer that adds or changes a widget (chat, generate, point edit), code SHALL write in `unasked` every filter of it that "When a filter is asked for" does not accept. No model call is made for it. A `Filter` widget has no mark. A filter equal to one of the same widget before the turn SHALL keep its state, unless the person's words now ask for it.

#### Scenario: The model adds a filter

- **WHEN** the request is "Total sales" and the widget has `vat_included` `eq` false
- **THEN** that filter is in `unasked`

#### Scenario: A later edit

- **GIVEN** a widget with `channel` `eq` "email", asked for in an earlier turn
- **WHEN** the person writes "make it a bar chart" and the filter stays
- **THEN** it is not in `unasked`

### Requirement: Which words are the person's own

The words SHALL be the person's messages since the last turn that did not end in a question, the present one included. A message equal to an option of the question it answers SHALL NOT count. For `generate` and the point edit they are the request text.

#### Scenario: A picked answer

- **GIVEN** the request "Total sales and sales by month" and a question with the option "Only amounts without VAT"
- **WHEN** the person picks it and the widgets filter `vat_included` `eq` false
- **THEN** the filter is in `unasked`

#### Scenario: Asked before the question

- **GIVEN** the request "won deals by person" and a question about the person
- **WHEN** an option is picked and the widget filters `stage` `eq` "won"
- **THEN** the filter is not in `unasked`

### Requirement: When a filter is asked for

A filter SHALL be asked for when the person's words hold: each of its text or number values as whole words, ignoring case, punctuation and a last "s"; for a yes/no value or an empty check, every word of the column name except "is", "has" and "id"; for a date or timestamp column, a word that names a time. The words that name a time are a closed English list. Any other filter is unasked.

#### Scenario: A value in the request

- **WHEN** the request is "refunds by month" and the filter is `type` `eq` "refund"
- **THEN** it is asked for

#### Scenario: A grouping is not a period

- **WHEN** the request is "sales by month" and the widget limits `issued_on` to the last 90 days
- **THEN** the filter is unasked

#### Scenario: Other words for the value

- **WHEN** the request is "deals we closed" and the filter is `stage` `eq` "won"
- **THEN** it is unasked, and the widget has the note
