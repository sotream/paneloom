## ADDED Requirements

### Requirement: The chat prompt says when the title is set

**Approved by the owner (8 Dec 2026).** Any change of prompt text needs the full Haiku + Sonnet run of `eval-measurement` (about 6 USD billed); it is one run shared with `widget-rows`, after both are implemented. The backend rule of `chat-panel` "The dashboard's name is set once by AI" holds without it.

In the unscoped `chat` and `chat-repair` system messages, the last sentence of the Changes line, `Set "title" only for a dashboard built from nothing or when asked.`, SHALL read, word for word: `Set "title" only when the dashboard has no widget yet and its title is "Untitled dashboard", or when the person asks to rename it; then say the new title in "text".` Nothing else of the system message changes, the scoped `chat` message has no such sentence (as before), and `generate`, `repair`, `edit` and `edit-repair` do not change. The sentence names no table, column, value or dataset of a seed, no database and no dialect. The room bound moves by the length of the difference; no other wording is cut for it.

#### Scenario: The unscoped chat line

- **WHEN** the unscoped `chat` and `chat-repair` messages are built for the four families, with and without a question allowed
- **THEN** each holds the new sentence once, in the Changes line, and the old sentence nowhere

#### Scenario: Other kinds unchanged

- **WHEN** the scoped `chat` message and the messages of `generate`, `repair`, `edit` and `edit-repair` are built
- **THEN** they equal, byte for byte, those of the same input before this change
