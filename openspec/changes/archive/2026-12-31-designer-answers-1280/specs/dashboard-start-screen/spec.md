## MODIFIED Requirements

### Requirement: The canvas while the AI waits for an answer

While the latest stored message of the AI is a question (`clarify`), the canvas of "Start from an idea" SHALL show `paneloom-07` at 432 × 192, `space-7` above one line, `body`, `text-muted`: "Answer in Ask AI, and your first widget will appear here.", with no heading and no idea cards. This overrides "When the start screen shows" and "Idea cards". The message box keeps its Ideas button and "/".

#### Scenario: A question on a new dashboard

- **GIVEN** an editor's first request was answered with a question
- **THEN** the canvas shows the illustration and the line, with no "Start from an idea" and no idea card

#### Scenario: Ideas elsewhere

- **WHEN** the person presses Ideas in the message box or types "/"
- **THEN** the ideas are offered as before
