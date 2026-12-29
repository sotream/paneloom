## MODIFIED Requirements

### Requirement: The match line

When a search matches inside a dashboard's widgets, its card SHALL show one more line under its second line, in `label` and `text-default`, naming them as "Which widgets the match line names" says, as "KPI: Revenue, Orders": the widgets of one type after its name, separated by ", ", the groups joined with " · " in the order the types first appear. The line SHALL be one line with an ellipsis. There SHALL be no line with no search.

#### Scenario: Type and titles

- **GIVEN** a dashboard "Sales" with KPI cards "Revenue" and "Orders" and a line chart "Margin"
- **WHEN** a person types "kpi"
- **THEN** its card shows "KPI: Revenue, Orders" under the second line, and the line chart is not named

#### Scenario: Only named widgets

- **WHEN** a person types "kpi" and a dashboard has a KPI with no title and a KPI "Orders"
- **THEN** the line reads "KPI: Orders", and with no titled KPI it reads "KPI"

#### Scenario: Two types

- **WHEN** a person types "revenue" and a dashboard has a KPI "Revenue" and a line chart "Revenue by month"
- **THEN** the line reads "KPI: Revenue · Line chart: Revenue by month"

#### Scenario: The name matched

- **WHEN** a person types "sales" and the dashboard is named "Sales overview"
- **THEN** the card has no match line, though one of its widgets is titled "Sales by region"

#### Scenario: A long line

- **WHEN** the matched titles do not fit the card
- **THEN** the line stays one line and ends with an ellipsis

## ADDED Requirements

### Requirement: Which widgets the match line names

A widget is named when its type or title holds a word that the name and the source did not already match. Only titled widgets are listed; when no matched widget of a type has a title the type stands alone ("KPI"), never "KPI: Orders + 1" or "KPI: KPI, Orders" (#878). There SHALL be no line when every word matched the name or the source.

#### Scenario: The source matched

- **WHEN** every word typed is in the source's name
- **THEN** the card has no match line
