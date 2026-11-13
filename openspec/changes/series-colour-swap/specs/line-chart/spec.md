## MODIFIED Requirements

### Requirement: Threshold

`LineChart` SHALL accept a `threshold` `{ value, label, bad }` (`bad` is `above` or `below`) for a chart of one to four series. A chart with a threshold SHALL skip series slot 2: its lines, legend swatches, end ticks and tooltip swatches SHALL take `data-series-1`, `data-series-3`, `data-series-4` and `data-series-5` in series order, whether or not any point breaches the threshold; a chart without one SHALL take `data-series-1` to `data-series-4`. The threshold SHALL be drawn under the series and over the grid: from the plot top down to the value when `bad` is `above` (from the value down to the baseline when `below`) a fill of `data-threshold-wash` with a 135° hatch of `data-threshold-hatch` (1 px every 5), a 1 px line in `data-semantic-threshold` dashed 3 / 2, and the label in `axis` / `data-semantic-threshold` at plot left + 6, 16 px above the line. A point of any series strictly on the bad side of the value SHALL be drawn as a 9 px dot in `data-semantic-threshold` with a 2 px ring in `surface-default`; the lines SHALL keep their series colours. The tooltip note of such a point SHALL read "Above target 24 h" ("Below" when `bad` is `below`; the label with its first letter lower-cased) for a chart of one series, and, for several series, one note per breaching series, "<series name>: above target 24 h".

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

#### Scenario: Breach with several series

- **WHEN** the tooltip is on a point where the second of two series is above the limit and the first is not
- **THEN** its note reads "<second series name>: above target 24 h" and only that series has the dot

### Requirement: Light and dark, tokens only

`LineChart` and its parts SHALL use token variables only for colours, spaces, radii, shadows and text styles, SHALL look right in the light and the dark theme, and SHALL have stories for the six frames of the design (in the shell; tooltip on a partial point; legend with three series; threshold; end labels; 4x3) in both themes. A test SHALL reject colour literals and font families in the stylesheet. The series tokens SHALL be the designer's export as it is: `data-series-4` is Iris (`#927EEC` light, `#7C54BE` dark) and `data-series-5` is Moss (`#3D8B3A` light, `#4E9E49` dark); `data-series-5` is used on a line only as the fourth line of a chart with a threshold, and `data-series-6` on no line.

#### Scenario: Dark theme

- **WHEN** the theme is dark
- **THEN** the colours come from the dark token values with no change to the component
