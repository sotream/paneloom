## ADDED Requirements

### Requirement: The prompt names columns in plain words

This requirement extends "The shortened system text". Every system message of `generate`, `repair`, `edit`, `edit-repair`, `chat` and `chat-repair`, in every family and with or without a question allowed, SHALL hold one new line, marked `[]`, right after its assumptions line, and the chat kinds SHALL name a widget, not a column, in single quotes. No other line SHALL change, except as "The chat rules are cut for room" says, and `buildSelectionPrompt` SHALL be unchanged.

#### Scenario: The new line

- **WHEN** any of the 56 system messages of the hash table is built
- **THEN** the line right after the line that starts `- Every widget except a Filter carries "assumptions"` (or, in `edit` and `edit-repair`, `- The replacement widget carries "assumptions"`) is, word for word, `- Every title, label, assumption, question and "text" names a column or table in plain words ("loan date" for loaned_at), not by its key.`, and it is in the message once

#### Scenario: The chat text line

- **WHEN** a `chat` (unscoped or scoped) or `chat-repair` system message is built
- **THEN** it holds `- Every "text" is plain words in one line: no double quotes (name a widget in single quotes), no line break, no braces.` and not the phrase `name a widget or a column in single quotes`

#### Scenario: Named nothing of a seed

- **WHEN** the new line is checked against the word lists of "Named nothing of a seed"
- **THEN** it names no seed word: its example is from the library domain of the other examples (`loaned_at`)

#### Scenario: The selection prompt

- **WHEN** `buildSelectionPrompt` is built with 0 and 2 earlier clarifications
- **THEN** its id is `select@3` and its recorded hashes pass unchanged

### Requirement: The chat rules are cut for room

Where a question is allowed, the `chat` (unscoped and scoped) and `chat-repair` system messages SHALL drop words of two lines that repeat another rule, 132 characters, so the room for the schema holds with the new line. `generate`, `repair`, `edit` and `edit-repair` SHALL NOT change for this.

#### Scenario: The chat room cut

- **WHEN** a `chat` (unscoped or scoped) or `chat-repair` system message is built with a question allowed
- **THEN** the question example line starts `- Example from another domain:` (it was `- A question is the whole answer and has exactly this form. Example from another domain:`, -58 characters: "and nothing else" of the clarification line already says it), and the words line is `- Words: { "outcome": "message", "text": <string, at most 400 characters> }. Say plainly what you cannot do.` (it was `- Words: { "outcome": "message", "text": <string, at most 400 characters> }, only for a question about the dashboard or for what no data could answer. Say plainly what you cannot do.`, -74 characters: the decision line (3) already says when to answer in words); with no question allowed neither line is in the message, as before
