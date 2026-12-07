## ADDED Requirements

### Requirement: Ideas under an answer about the data

When the latest answer is a text answer (`message`) to a question about what data there is, up to three ideas SHALL show under it as `ChatOptions` buttons (the secondary `s` buttons of "Clarify"), for example "MRR by plan". A click SHALL send the idea as a message, as an option of a question does. The ideas SHALL be the suggestions of the dashboard's source (`GET /api/v1/sources/{id}/suggestions`, "Suggestions come from numeric columns": built in code, no model call), in the order the API returns them, without those the dashboard already shows (a suggestion whose text equals, ignoring case and surrounding spaces, the title of a widget of the dashboard), at most three. With none left, a failed request or no `use` on the source, no buttons show and nothing else changes. They SHALL show only under the latest answer, only for a person who can edit, and only while no turn runs; once a message is sent they are gone and do not come back. The same ideas show again after a reload while the answer is still the latest. A question is about what data there is when its words, ignoring case and punctuation, hold one of "what data", "which data", "what tables", "which tables", "what columns", "which columns", "what fields", "which fields", "what is in the source", "what's in the source", "what does the source have", "what does this source have", "what data this source has", "what can I ask", "what can I build", "what can you show". The list is English only and closed; a question in another language or put another way gets no ideas. Ideas SHALL NOT show under any other answer. This is a rule in the frontend: the model's prompt and the answer's shape do not change, and nothing is stored.

#### Scenario: Ideas after a question about the data

- **GIVEN** the source suggests "Total mrr", "Mrr per month", "Churned accounts by plan" and "Latest metrics", and the dashboard shows "Total mrr"
- **WHEN** the person asks "what data this source has?" and the answer is a text answer
- **THEN** three buttons "Mrr per month", "Churned accounts by plan" and "Latest metrics" show under the answer

#### Scenario: A click sends the idea

- **WHEN** the person clicks "Mrr per month"
- **THEN** it is sent as a message, the buttons are gone, and the answer to it is shown

#### Scenario: Only the latest answer

- **WHEN** the person sends another message after the answer with ideas
- **THEN** the earlier answer shows no buttons

#### Scenario: Not for a viewer

- **WHEN** a person who cannot edit opens the conversation
- **THEN** no idea buttons show

#### Scenario: Another question

- **WHEN** the person asks "show revenue by month" and the answer is a text answer
- **THEN** no idea buttons show

#### Scenario: Nothing left

- **GIVEN** the dashboard already shows every suggestion, or the request for suggestions fails
- **WHEN** the person asks what data there is
- **THEN** the answer shows with no buttons and no error
