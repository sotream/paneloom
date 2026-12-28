## ADDED Requirements

### Requirement: The canvas while the AI waits for an answer

While the latest stored message of the AI is a question (`clarify`), the canvas of "Start from an idea" SHALL show `paneloom-07` in place and one line under it, `body`, `text-subtle`: "Answer in Ask AI, and your first widget will appear here.", with no heading and no idea cards. This overrides "When the start screen shows" and "Idea cards". The light bulb and "/" keep their ideas.

#### Scenario: A question on a new dashboard

- **GIVEN** an editor's first request was answered with a question
- **THEN** the canvas shows the illustration and the line, with no "Start from an idea" and no idea card

#### Scenario: Ideas elsewhere

- **WHEN** the person opens the light bulb or types "/"
- **THEN** the ideas are offered as before

### Requirement: When the waiting line goes

The waiting state SHALL stay while the person's answer is being worked on and after it fails or is stopped. It SHALL end when a newer answer of the AI is not a question. After a source change in the chat removes the question's options, the question no longer counts until the page is reloaded. A viewer's empty canvas is unchanged.

#### Scenario: Answered with a text

- **WHEN** the next answer is a text
- **THEN** the heading, its line and the idea cards are back

#### Scenario: No flash

- **WHEN** the person answers the question
- **THEN** no idea card appears while the turn runs
