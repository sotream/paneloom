## ADDED Requirements

### Requirement: Autofill keeps the field's tokens

A text field filled by the browser's autofill SHALL keep the field's own tokens (background `surface-default`, text `text-default`) in light and dark; the browser's yellow or blue fill SHALL NOT show.

#### Scenario: Autofill

- **WHEN** the browser autofills the Password field of the Connect form
- **THEN** the field looks as an unfilled one with the same text colour
