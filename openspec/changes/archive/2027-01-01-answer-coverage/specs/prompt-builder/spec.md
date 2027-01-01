## ADDED Requirements

### Requirement: Prompt versions of answer-coverage

The `chat` and `chat-repair` prompts that allow a question SHALL move to the next free ids in all four families and differ from the last ones only by the line of `model-prompt`. Their size bounds SHALL grow by the length of that line, and no other text SHALL be cut. Every other prompt SHALL keep its id and stay byte for byte the same.

#### Scenario: Only chat moves

- **WHEN** the prompts are built before and after this change
- **THEN** only `chat` and `chat-repair` with a question allowed differ, by one line
