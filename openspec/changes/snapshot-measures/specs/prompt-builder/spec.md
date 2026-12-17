## ADDED Requirements

### Requirement: Prompt versions and size bounds of snapshot-measures

All eight tables SHALL move to new ids (`generate` 171 to 178 and chat 173 to 180 as drafted) and differ from the last ones only by the line of `model-prompt`. No text SHALL be cut: the bounds move to the lowest whole percent that holds the new lengths and the room bounds by the added characters, measured when the text is final.

#### Scenario: Only the new line

- **WHEN** each of the eight system messages is built
- **THEN** it equals the last one plus the one line, and a message of a prompt with no daily table differs by that line alone

#### Scenario: Within the moved bounds

- **WHEN** the six kinds are built for the four families
- **THEN** each is within the new bound and `promptLimits` holds
