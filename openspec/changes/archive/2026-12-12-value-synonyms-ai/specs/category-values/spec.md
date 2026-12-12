## MODIFIED Requirements

### Requirement: What Settings says

The Settings screen SHALL list under "Where your data goes" the line "Category values: sent" or "Category values: not sent" and the sentence "The distinct values of columns that hold at most 20 short values, such as a status. Never from hidden columns or columns that look personal, except city names (below).", and, directly under it, the line "City names: sent" or "City names: not sent" (the same as "Category values": it follows the setting) with the sentence "The values of a column named city, only to suggest that two spellings are the same place, in a separate small request. You confirm every merge." (for review by the designer) An admin SHALL have a switch "Send category values" with the first sentence as its help (the switch also governs city names; there is no second switch). The egress description of the model provider SHALL report `categoryValues` with the other categories.

#### Scenario: On

- **WHEN** the setting is on
- **THEN** the line reads "Category values: sent" with the sentence

#### Scenario: Off

- **WHEN** an admin turns the switch off and saves
- **THEN** the line reads "Category values: not sent"

#### Scenario: A viewer

- **WHEN** a viewer opens Settings
- **THEN** the line is shown and there is no switch

#### Scenario: City names follow the setting

- **WHEN** the setting is on, then an admin turns it off and saves
- **THEN** the line "City names: sent" reads "City names: not sent" with it, and no synonym request is sent (`value-synonyms`)
