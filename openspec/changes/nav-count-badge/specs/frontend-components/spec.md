## ADDED Requirements

### Requirement: CountBadge

`CountBadge` SHALL take `count` (a whole number) and draw it as a badge: 16 px high, at least 16 px wide, `space-1` at its sides, rounded by half its height, `surface-inverse` fill, the number in `text-inverse`, `caption`, tabular figures. A count of 100 or more SHALL show "99+". A count of 0 or less SHALL render nothing. The badge SHALL be `aria-hidden` and SHALL keep its colours on hover, selection and focus of the control around it.

#### Scenario: Three and many

- **WHEN** `CountBadge` is rendered with 3 and with 140
- **THEN** it shows "3" and "99+", and is `aria-hidden`

#### Scenario: None

- **WHEN** `count` is 0
- **THEN** nothing is rendered

#### Scenario: Tokens

- **WHEN** the badge's rule is read
- **THEN** it uses `var(--color-surface-inverse)`, `var(--color-text-inverse)` and `var(--space-1)`, and no literal colour

### Requirement: NavItem count

`NavItem` SHALL take an optional `count` and `countLabel`. With `count` above 0 it SHALL draw a `CountBadge` `space-2` after the label, and the link's accessible name SHALL be the label, a comma and `countLabel` when it is given. With `count` 0 or absent the markup SHALL be as before this change. The item's height and padding SHALL not change.

#### Scenario: Three

- **WHEN** `<NavItem href="#/alerts" count={3} countLabel="3 need attention">Alerts</NavItem>` is rendered
- **THEN** the link shows "Alerts" and a badge "3", and its accessible name is "Alerts, 3 need attention"

#### Scenario: None

- **WHEN** `count` is 0 or absent
- **THEN** there is no badge and the markup is the same as without the prop
