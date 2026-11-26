## MODIFIED Requirements

### Requirement: Theme toggle

The theme toggle SHALL be an icon button between New dashboard and the account menu, showing a moon in the light theme and a sun in the dark theme, with a tooltip and an `aria-label` that name its action ("Switch to dark theme" or "Switch to light theme"). It SHALL have a hover gesture for the icon it shows (the rays of the sun turn slightly, the moon rocks a little) and the turn of the incoming icon on press, and SHALL follow the toggle rule of `controls`: the incoming icon does not play its hover gesture while the pointer or focus is still on the button. Pressing it SHALL store Light or Dark in the browser. Until it is pressed the theme SHALL follow `prefers-color-scheme`. Settings -> General SHALL offer System, Light and Dark. A browser that blocks storage SHALL still switch the theme for the page's life.

#### Scenario: First visit

- **WHEN** a browser prefers dark and has no stored choice
- **THEN** the app is dark and the toggle offers "Switch to light theme"

#### Scenario: Back to System

- **WHEN** the person chose Dark with the toggle and then selects System in Settings -> General
- **THEN** the stored choice is cleared and the theme follows `prefers-color-scheme` again

#### Scenario: Storage blocked

- **WHEN** reading or writing storage throws
- **THEN** the toggle still works and nothing is shown as an error

#### Scenario: Hover, press, hover again

- **WHEN** the pointer enters the toggle, the toggle is pressed, and the pointer stays
- **THEN** the shown icon's gesture plays on the enter, the new icon turns in on the press and plays no hover gesture, and after the pointer leaves and enters again the new icon's gesture plays
