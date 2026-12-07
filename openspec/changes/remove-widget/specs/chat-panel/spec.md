## MODIFIED Requirements

### Requirement: Selected-widget scope

A widget SHALL become the scope by a click on its body, Show query or Edit. The selected widget and the scope chip are one state: the card is drawn selected (the shell's own selected state; the fill `accent-wash` is the highlight of a widget changed through the chat only) exactly while the panel shows the chip, and the inspector, when it is open, is on that widget. The panel SHALL show the chip above the message box: the widget's type glyph (16 px, the icon of its type as a change row draws it: `hash`, `chart-line`, `chart-bar`, `table-2`, `funnel`), its title and a clear control ("▤ Sales by category ×"). A click on the glyph or the title SHALL scroll the canvas so that the widget is in view (`block: "nearest"`, no smooth scroll under reduced motion) and peek it for about 1 s (the widget is selected, and "Peek" of `widget-shell` lets `selected` win, so the visible result is the scroll); it SHALL NOT clear or change the selection. On hover the chip's border SHALL become `text-muted`. The field's placeholder with a widget selected SHALL stay "Describe a change to this widget". The state SHALL be cleared by the chip's × , by a click on the empty canvas (the page around and between the cards, not a card, the filter bar or the inspector) and by Escape (unless a dialog, a menu or a list that has focus takes the key), and clearing it SHALL close the inspector. A message SHALL then change only that widget, with its pinned fields restored. A request to remove it ("A removal asked for with a widget selected") gets the usual removal proposal for that widget, and a request to add a widget or to change another one SHALL be refused, and the refusal SHALL be the fixed sentence of "A refusal with a widget selected" (it tells the person to clear the selection with × and ask again). With no widget selected a message MAY add, replace or propose removing any widgets, and a pinned field SHALL still not change. When the selected widget leaves the dashboard (Undo, a version restored from History, a removal), the chip SHALL go with no message. A request already sent SHALL keep its widget when the selection changes afterwards. A request to add a widget sent while one is selected SHALL get a text answer and no extra button.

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

#### Scenario: The chip

- **WHEN** a `BarChart` "Sales by category" is selected
- **THEN** the chip above the box shows the `chart-bar` glyph at 16 px, "Sales by category" and a ×, and the placeholder says "Describe a change to this widget"

#### Scenario: Chip click

- **WHEN** the person clicks the glyph or the title of the chip while the widget is out of view
- **THEN** the canvas scrolls to the widget, the widget stays selected and the chip stays

#### Scenario: Chip hover

- **WHEN** the pointer is on the chip
- **THEN** its border is `text-muted`

#### Scenario: The widget leaves

- **GIVEN** a widget is selected and its chip is shown
- **WHEN** Undo, a restore from History or a removal takes the widget off the dashboard
- **THEN** the chip goes and no message is shown

#### Scenario: A request keeps its widget

- **GIVEN** a request was sent with "Sales by category" selected and is running
- **WHEN** the person selects another widget or clears the selection
- **THEN** the running request is still for "Sales by category"

#### Scenario: Adding while a widget is selected

- **WHEN** a widget is selected and the person asks to add a new chart
- **THEN** the answer is a text, the fixed sentence of "A refusal with a widget selected" when it is a refusal, and there is no extra button

#### Scenario: Remove with a selection

- **GIVEN** the widget "Sales by category" is selected
- **WHEN** the person writes "remove"
- **THEN** the panel shows one removal row for "Sales by category" and the button "Remove 1 widget", and nothing is removed until it is pressed

#### Scenario: Add with a selection

- **GIVEN** a widget is selected
- **WHEN** the person writes "add a table of orders by month"
- **THEN** nothing is added, and the answer is the fixed sentence "I can only change the selected widget. To add or change another one, clear the selection with × and ask again. To remove this one, use “Remove widget” in Edit."

### Requirement: A removal proposal

The rows of a removal proposal SHALL be change rows with no action word. Only under the latest answer, for a person who can edit, the panel SHALL show one `Button` of size `s`, secondary (no red), "Remove N widgets" ("Remove 1 widget" for one). An older proposal SHALL keep its rows with no button and no mark. There SHALL be no Dismiss. A removal proposal SHALL have no sentence that repeats the request ("You asked to remove the …") and no other text of the answer: only its rows and the button, whether a widget was selected or not. The answer's stored `text` is kept for the history and is not shown.

#### Scenario: The latest proposal

- **WHEN** the latest answer proposes removing two widgets
- **THEN** its rows have no action word and under them a secondary `s` button "Remove 2 widgets" is shown, and there is no Dismiss

#### Scenario: An older proposal

- **WHEN** the person sends another message after a proposal
- **THEN** the proposal keeps its rows, with no button and no mark

#### Scenario: No repeated request

- **WHEN** a removal proposal is shown, from a message with a widget selected and from one with none
- **THEN** the panel shows only the rows and the button, and no sentence that repeats the request

## ADDED Requirements

### Requirement: A removal asked for with a widget selected

With a widget selected (`widgetId` on the message), a message that is only a request to remove that widget SHALL be answered by the chat route without a model call, with a `propose_remove` outcome for that one widget: the stored answer has `widgets` with the selected widget (its title and `type`, as "A removal proposal carries its widget types"), as for any proposal. A message is such a request when, ignoring case and punctuation, its words are one of "delete", "remove", "hide", "drop", "get rid of" and nothing else but the words "please", "this", "it", "the", "selected", "widget" and the widget's own title. Any other message goes to the model as before, and the prompts do not change. The list is a closed list of English words, decided by the owner; a removal asked for in another language reaches the model and is refused by the sentence of "A refusal with a widget selected", whose last sentence points to the button. The rule never removes anything: the proposal needs the person's "Remove 1 widget" as every proposal does ("A removal proposal"). The turn SHALL write the usual `chat` audit entry (with no model and no prompt ids) and SHALL count against the rate limit as a message does.

#### Scenario: Words that mean remove

- **GIVEN** the widget "MRR by country" is selected
- **WHEN** the person writes "Delete", "remove it", "Hide this widget please" or "remove MRR by country"
- **THEN** each is answered with a removal proposal for "MRR by country", no model was called, and the answer holds the row and the button "Remove 1 widget"

#### Scenario: More than a removal

- **GIVEN** a widget is selected
- **WHEN** the person writes "remove the legend" or "hide the zero rows"
- **THEN** the message goes to the model as before ("hide the zero rows" is an ordinary change of the widget and is answered with changes), and no proposal is made

#### Scenario: Nothing is removed at once

- **WHEN** the person writes "delete" with a widget selected
- **THEN** the dashboard's version is unchanged until "Remove 1 widget" is pressed

#### Scenario: Without a selection

- **WHEN** the person writes "delete MRR by country" with no widget selected
- **THEN** the message goes to the model as before and may be answered with a proposal

### Requirement: A refusal with a widget selected

When a message with a widget selected (`widgetId`) is refused, the chat route SHALL replace the answer's text with this fixed sentence, in English, with the typographic quotes: "I can only change the selected widget. To add or change another one, clear the selection with × and ask again. To remove this one, use “Remove widget” in Edit." The replacement SHALL apply to a refusal only. A refusal is recognised on what the model already returns, without a change of any prompt: the turn has a `widgetId`, the model's outcome is `message` (a scoped turn cannot propose a removal, `packages/model/src/chat.ts`), and the answer's text mentions the selection (the word "selected" or "selection": the scoped prompt tells the model to say that one widget is selected and the selection must be cleared first). The answer SHALL keep the outcome `message` and be stored and shown with the fixed sentence as its text. A `changes` answer (an ordinary change of the selected widget, such as "Hide the zero rows"), a `clarify` answer, and a `message` answer that does not mention the selection (the data cannot answer, a question about the widget) SHALL NOT be replaced. The sentence SHALL NOT be added to any answer of a turn with no widget selected, and no prompt text, prompt id or golden prompt file SHALL change.

#### Scenario: Another widget is refused

- **GIVEN** a widget is selected
- **WHEN** the person asks to change another widget and the model answers in words that one widget is selected
- **THEN** the stored and shown answer is the fixed sentence, whatever the model's words were

#### Scenario: An ordinary change is not a refusal

- **GIVEN** a widget is selected
- **WHEN** the person writes "Hide the zero rows" and the model answers with `changes`
- **THEN** the change is made as before and no fixed sentence is shown

#### Scenario: Other words stay

- **GIVEN** a widget is selected
- **WHEN** the model answers in words that do not mention the selection ("The data has no forecast")
- **THEN** that answer is shown as it is

#### Scenario: No selection

- **WHEN** a message is sent with no widget selected and the model answers in words
- **THEN** the fixed sentence is not used
