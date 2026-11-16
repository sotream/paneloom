## Why

In the Edit tab's Settings, the title field saves on Enter and on blur. A save sets the Settings busy, which disables the input, and a disabled focused input loses focus; its blur then commits again while the widget still holds the old title, so a second save follows: two `PUT`s, two versions and two History entries for one change. A person who presses Enter and clicks away quickly can cause the same. It showed as a flaky test under load.

## What Changes

- A title change is saved once. While a save of the title is in flight, another commit of the title (Enter or blur) does nothing; when the save has finished, a commit of an unchanged title does nothing as before.

## Capabilities

### Modified Capabilities

- `widget-inspector` (see `edit-tab-settings-and-pins`): the title field's commit.

## Impact

- `packages/frontend/src/canvas/settings.tsx` (`TitleField`), a test that blurs during the save and expects one `PUT`, `CHANGELOG.md`.

## Out of scope

- Other fields of the Settings (they save on a change, not on blur).
