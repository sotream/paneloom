## MODIFIED Requirements

### Requirement: The model never sees a finding

The messages of outcome `propose_merge` and `merged`, and the person's picks, SHALL NOT be part of the conversation that `chat`, `generate` or `edit` send to the model, as the messages before a source change are not (`chat-panel`, "The model sees only the messages after a source change"). A person's message handled by the code of "Part 3, a merge by hand" SHALL NOT be sent either. The finding code of this capability changes no prompt text; what the model is told about the rules a person made is `value-rules-in-prompt` (`model-prompt`), and never a finding, a card or a pick.

#### Scenario: History for the model

- **GIVEN** a conversation with a finding, a pick and a later request
- **WHEN** the request is sent to the model
- **THEN** the messages sent hold the request and the earlier model turns, and none of the finding, the pick or their text
