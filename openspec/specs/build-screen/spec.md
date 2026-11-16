# build-screen Specification

## Purpose
TBD - created by archiving change share-request-with-viewers. Update Purpose after archive.

## Requirements

### Requirement: The request is visible to everyone who can open the dashboard

The Build screen SHALL show under the request field the fixed sentence "Your request is kept with the dashboard and is visible to everyone who can open it." The sentence SHALL be part of the field's accessible description and SHALL NOT depend on the role, the source or the text typed.

#### Scenario: The sentence is shown

- **WHEN** the Build screen is open
- **THEN** the sentence is under the request field, and the field's accessible description includes it

#### Scenario: Typing does not hide it

- **WHEN** the user types a request
- **THEN** the sentence stays
