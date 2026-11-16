# category-labels Specification

## Purpose
TBD - created by archiving change sort-by-and-labels. Update Purpose after archive.

## Requirements

### Requirement: An empty category reads "(No <field label>)"

A category with no value (`null`, `undefined`, an empty string or whitespace) SHALL be labelled `(No <label>)` wherever `label-empty-category` labelled it: `<label>` is the table column's `label`, or for a bar or line chart the dimension's alias with underscores as spaces, or a `Filter` widget's `label`; a label that is one capitalised word SHALL be lower-cased ("(No owner)"), any other written as it is ("(No lead source)", "(No SKU)"); with no label the text SHALL be `(No value)`. The label SHALL replace "(empty)" everywhere, and in a bar row and a table cell it SHALL be drawn in the `text-subtle` token. The data, the matching of a filter option, the sort order and every copied text SHALL NOT change.

#### Scenario: Leads by owner

- **WHEN** a bar chart grouped by `owner` has a row whose owner is `NULL`
- **THEN** the bar's label is "(No owner)" in the subtle colour, its accessible name is "(No owner), 11" and its tooltip is "(No owner)"

#### Scenario: A table column with a label

- **WHEN** a text column labelled "Lead source" is empty in a row
- **THEN** the cell reads "(No lead source)" in the subtle colour

#### Scenario: No label

- **WHEN** a result has no dimension to name
- **THEN** the text is "(No value)"
