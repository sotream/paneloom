## ADDED Requirements

### Requirement: Natural order of a bar chart is the same rule

A `BarChart` with `categoryOrder: "natural"` SHALL list its categories in the natural order of its dimension column (an enum column in its enum order; otherwise the rule of `filter-controls`), ascending, or descending when its `orderBy` is the category descending, instead of in the order the rows arrived in. A bar chart whose `orderBy` is its measure SHALL keep the order of the rows. "Natural order" in Sort by SHALL mean this order; its direction toggle SHALL reverse it. A category with no value SHALL be last in either direction.

#### Scenario: An enum category

- **WHEN** a bar chart is by an enum column new, qualified, won, lost with natural order
- **THEN** its bars read new, qualified, won, lost, and with the direction reversed lost, won, qualified, new

#### Scenario: A text category

- **WHEN** the categories are "Pro", "Free", "Enterprise" with natural order
- **THEN** the bars read Enterprise, Free, Pro

#### Scenario: By the measure

- **WHEN** the bar chart is sorted by its measure ascending
- **THEN** the bars keep the order of the rows and Sort by does not read "Natural order"
