## ADDED Requirements

### Requirement: Prompt versions of snapshot-measures

All eight tables SHALL move to new ids (`generate` 179 to 186 and chat 181 to 188) and differ from the last ones only by the line of `model-prompt`. No text SHALL be cut. Ids 171 to 178 and 173 to 180 were the first wording and are no longer built.

#### Scenario: Only the new line

- **WHEN** each of the eight system messages is built
- **THEN** it equals the last one plus the one line, and a message of a prompt with no daily table differs by that line alone

### Requirement: Size bounds of snapshot-measures

The bounds SHALL move to the lowest whole percent that holds the new lengths, and the room bounds by the added characters, measured when the text is final.

#### Scenario: The measured figures

- **WHEN** the final text is measured
- **THEN** the line is 843 characters (844 in each system message), the size bound is 103 % of the length before `prompt-diet`, and the room is 22 863 for the shop chat cases and 1 737 for the simple tier

#### Scenario: Within the moved bounds

- **WHEN** the six kinds are built for the four families
- **THEN** each is within the new bound and `promptLimits` holds
