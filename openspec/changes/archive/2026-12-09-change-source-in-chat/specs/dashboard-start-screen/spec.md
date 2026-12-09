## MODIFIED Requirements

### Requirement: The source trigger in the field

The source of the start screen SHALL be chosen with a trigger inside the message field, at its bottom left: a ghost `Button` of size `s` with no border, holding the source type's icon (`file-text` for `csv`, `database` for `postgres` and `mysql`, the icons of `SOURCE_TYPES`), the source's name and `chevron-down`; on hover its fill is `surface-hover`. The name SHALL be cut in the middle when it does not fit (the trigger is at most as wide as the field leaves beside the send button), with the whole name as its `title`. Its accessible name SHALL be "Data source" followed by the name. It SHALL open the source `SelectMenu` of "The source picker in Ask AI" (`chat-panel`): the same rows, order, search, the actions of an admin and their dialogs. The menu SHALL open above the trigger when there is not room for it below. Choosing a source SHALL change the source of the draft (or move a stored dashboard that never had a turn) and SHALL leave the text in the field as it is, with one exception: when the field holds an idea the person has not edited, the field SHALL be cleared. An idea the person has not edited is the text an idea card put into the field ("Idea cards") while the field has had no input from the person since: any typing, deleting or pasting, even one that restores the same characters, makes it the person's own text. Text typed by the person, and an idea that was edited, SHALL stay. Clearing the field SHALL NOT send anything, and the idea cards are then those of the new source. Focus returns to the trigger. The same trigger, in the chat of a dashboard with a conversation, is "A source change in the chat" of `chat-panel`.

#### Scenario: The trigger

- **GIVEN** a draft on the CSV source "Shop orders"
- **WHEN** the describe step is shown
- **THEN** the field holds, at its bottom left, a borderless button with the `file-text` icon, "Shop orders" and a chevron, named "Data source Shop orders", whose fill is `surface-hover` while hovered

#### Scenario: Changing the source keeps the text

- **GIVEN** the field holds "Revenue per month" and the source is "Shop"
- **WHEN** the person opens the trigger and chooses "CRM"
- **THEN** the trigger names "CRM", the field still holds "Revenue per month", the idea cards are those of "CRM", and nothing is sent

#### Scenario: An unedited idea is cleared

- **GIVEN** a draft on "Shop" whose field holds the text of the idea card "Revenue per month", activated and not changed
- **WHEN** the person chooses "CRM" with the trigger
- **THEN** the field is empty, nothing is sent, the idea cards are those of "CRM", and focus is on the trigger

#### Scenario: An edited idea stays

- **GIVEN** the person activated the card "Revenue per month" and added " by region" to it
- **WHEN** the person chooses "CRM" with the trigger
- **THEN** the field still holds "Revenue per month by region"

#### Scenario: An idea typed back by hand

- **GIVEN** the person activated a card, deleted its text and typed it again, character for character
- **WHEN** the person chooses another source
- **THEN** the field keeps the text, because the person has edited it

#### Scenario: Choosing the same source

- **GIVEN** a field that holds an unedited idea
- **WHEN** the person opens the trigger and chooses the source that is already chosen
- **THEN** nothing changes and the field keeps the idea
