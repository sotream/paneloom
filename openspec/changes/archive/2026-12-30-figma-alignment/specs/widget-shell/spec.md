## ADDED Requirements

### Requirement: The peek border is quiet

Peek SHALL be a 2 px `border-default` border (1 px plus a 1 px inset shadow), in place of `border-strong`, and SHALL still win over hover. `selected` still wins over it.

#### Scenario: Peek under the pointer

- **WHEN** a peeked widget is hovered
- **THEN** its border stays `border-default`
