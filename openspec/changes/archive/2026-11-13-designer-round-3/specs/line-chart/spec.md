## MODIFIED Requirements

### Requirement: Threshold

`LineChart` SHALL accept a `threshold` `{ value, label, bad }` (`bad` is `above` or `below`) for a chart of one to four series. A chart with a threshold SHALL skip series slot 2: its lines, legend swatches, end ticks and tooltip swatches SHALL take `data-series-1`, `data-series-3`, `data-series-4` and `data-series-5` in series order, whether or not any point breaches the threshold; a chart without one SHALL take `data-series-1` to `data-series-4`. The threshold SHALL be drawn under the series and over the grid: from the plot top down to the value when `bad` is `above` (from the value down to the baseline when `below`) a fill of `data-threshold-wash` with a 135° hatch of `data-threshold-hatch` (1 px every 5), a 1 px line in `data-semantic-threshold` dashed 3 / 2, and the label in `axis` / `data-semantic-threshold` at plot left + 6, 16 px above the line. A point of any series strictly on the bad side of the value SHALL be drawn as a 9 px dot in `data-semantic-threshold` with a 2 px ring in `surface-default`; the lines SHALL keep their series colours. In the tooltip, the value of every series that is strictly on the bad side at the hovered point SHALL be drawn in `data-semantic-threshold` (its name and swatch keep their colours). One note below the rows SHALL say it: "Above target 24 h" ("Below" when `bad` is `below`; the label with its first letter lower-cased) for a chart of one series, and, for several series, the names of the series that crossed in series order, joined by ", ", then " above target 24 h" ("below" when `bad` is `below`): "Team B, Team C above target 24 h". With no series on the bad side there SHALL be no note and no coloured value.

#### Scenario: Target 24 h

- **WHEN** a chart has the threshold 24 labelled "Target 24 h" and two points above 24
- **THEN** the area above the line is hatched, the line is dashed 3 / 2 and labelled "Target 24 h", and the two points are 9 px dots with a ring

#### Scenario: Lower is bad

- **WHEN** `bad` is `below`
- **THEN** the area is from the line down to the baseline and the points under the value are marked

#### Scenario: Several series skip slot 2

- **WHEN** three series are given with a threshold
- **THEN** they are drawn in `data-series-1`, `data-series-3` and `data-series-4`, the legend swatches and tooltip swatches match, and the threshold is drawn

#### Scenario: Without a threshold

- **WHEN** three series are given with no threshold
- **THEN** they are drawn in `data-series-1`, `data-series-2` and `data-series-3`

#### Scenario: Several series over the threshold

- **WHEN** the tooltip is on a point where Team B and Team C are above the limit and Team A is not
- **THEN** the values of Team B and Team C are in `data-semantic-threshold`, Team A's is in the default text colour, and one note below the rows reads "Team B, Team C above target 24 h"

#### Scenario: One series over the threshold

- **WHEN** the tooltip is on a point of a one-series chart above the limit
- **THEN** its value is in `data-semantic-threshold` and the note reads "Above target 24 h"

#### Scenario: Lower is bad in the tooltip

- **WHEN** `bad` is `below` and two series are under the value
- **THEN** the note reads "Team B, Team C below target 24 h"

#### Scenario: No series over the threshold

- **WHEN** the tooltip is on a point where no series is on the bad side
- **THEN** no value is coloured and there is no threshold note
