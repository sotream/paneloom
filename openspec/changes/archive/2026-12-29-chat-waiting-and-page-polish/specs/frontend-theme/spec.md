## ADDED Requirements

### Requirement: Native controls follow the app theme

`color-scheme` of the page SHALL follow the theme in use: `light` when Light is chosen, `dark` when Dark is chosen, and the system's (`light dark`) with System, so native scrollbars and controls never show the other theme.

#### Scenario: Dark app on a light system

- **GIVEN** a light system and the Dark theme chosen
- **THEN** the computed `color-scheme` of the root is `dark`

### Requirement: Thin scrollbars everywhere

Every scrollbar of the app SHALL be thin, a `border-strong` thumb on a transparent track, as `ScrollArea` draws it. Scrollbars SHALL NOT be hidden to achieve this; the tab strip, which already hides its own, is unchanged.

#### Scenario: A menu and the chat

- **WHEN** the chat, the inspector or a menu scrolls with a mouse in either theme
- **THEN** its scrollbar is thin, `border-strong` on a transparent track
