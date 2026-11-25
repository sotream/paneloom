## MODIFIED Requirements

### Requirement: A chat question that carries its outcome

In a chat turn (`chat`, `chat-repair`), an answer object with exactly the keys `outcome` and `clarification`, `outcome` being `"clarification"`, SHALL be read as `{ "clarification": <the same value> }`, with every rule of "Clarifications" and "Parse errors that help the repair". Any other object SHALL be read as today. `generate`, `repair`, `edit` and `edit-repair` SHALL NOT read it. Since `full-run2-prompt-fixes`, the chat prompt shows the question in this wrapped form (`model-prompt` "The chat question carries its outcome in the prompt") and its examples in the plain form; both SHALL stay accepted and SHALL give the same result.

#### Scenario: The wrapped question of the billed run

- **WHEN** a chat turn with a question allowed gets `{"outcome":"clarification","clarification":{"question":"Best by which measure?","options":["Lead count","Won amount","Lead amount"]}}` (Haiku's first attempt in `chat-clarify-vague`)
- **THEN** the turn ends with `outcome` `"clarify"`, the question "Best by which measure?" and the three options, after one provider call, with no repair prompt

#### Scenario: The same as the plain form

- **WHEN** the wrapped form and the plain form `{"clarification":{…}}` of the same question are each given to a chat turn
- **THEN** both give the same result and the same trace outcome for the attempt

#### Scenario: A wrapped question that breaks the shape

- **WHEN** a chat turn gets `{"outcome":"clarification","clarification":{"question":"Which?","options":["A"]}}`
- **THEN** the attempt fails with `invalid_clarification` and the cause `it has 1 option(s); give 2 to 4`, as the plain form would

#### Scenario: Not the wrapped form

- **WHEN** a chat turn gets `{"outcome":"clarification","clarification":{"question":"Which?","options":["A","B"]},"text":"x"}` or `{"outcome":"clarify","clarification":{"question":"Which?","options":["A","B"]}}`
- **THEN** each is read as today: an `invalid_value` issue at `/outcome` and a repair

#### Scenario: No question allowed

- **WHEN** a chat turn with 2 earlier clarifications gets the wrapped form of a valid question
- **THEN** the attempt is `clarification_not_allowed`, as for the plain form

#### Scenario: Generate does not read it

- **WHEN** `parseModelOutput` (the reading of `generate`, `repair`, `edit` and `edit-repair`) gets the wrapped form of a valid question
- **THEN** the result has `kind` `"json"` and the object is returned as it is

#### Scenario: The form the prompt shows

- **WHEN** a chat turn with a question allowed gets `{"outcome":"clarification","clarification":{"question":"Best by which measure?","options":["Won amount","Lead count","Average amount"]}}`, the form of the clarification line of the chat prompt
- **THEN** the turn ends with `outcome` `"clarify"` after one provider call, and the plain form `{"clarification":{…}}` of the same question gives the same result
