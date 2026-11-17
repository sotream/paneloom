## MODIFIED Requirements

### Requirement: Selected-widget scope

A widget SHALL become the scope by a click on its body, Show query or Edit. The selected widget and the scope chip are one state: the card is drawn selected (its border and ring; the fill `accent-wash` is the highlight of a widget changed through the chat only, and the card's selected state has no other fill) exactly while the panel shows the chip, and the inspector, when it is open, is on that widget. The panel SHALL show the chip above the message box with the widget's title and a clear control ("Sales by category ×"). The state SHALL be cleared by the chip's × , by a click on the empty canvas (the page around and between the cards, not a card, the filter bar or the inspector) and by Escape (unless a dialog, a menu or a list that has focus takes the key), and clearing it SHALL close the inspector. A message SHALL then change only that widget, with its pinned fields restored. With no widget selected a message MAY add, replace or propose removing any widgets, and a pinned field SHALL still not change.

#### Scenario: Scoped message

- **WHEN** a KPI card is selected and the person writes "Use the average"
- **THEN** only that card changes and the panel lists any pinned paths that were put back

#### Scenario: Clearing the scope

- **WHEN** the person clears the scope chip
- **THEN** the next message is not limited to a widget, the card is no longer drawn selected and an open inspector closes

#### Scenario: Empty canvas and Escape

- **GIVEN** a widget is selected and its chip is shown
- **WHEN** the person clicks the empty canvas, or presses Escape
- **THEN** the chip is gone, the card is not selected and the next message is not limited to a widget
