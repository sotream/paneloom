## Why

The implementer of `sign-in-page` built the screen against the designer's Figma frames (522:14900, 524:14915, 537:15131, 535:14984). Where the frames differ from the spec, the code follows the frames. The owner decided on 2026-11-20 that the spec records the Figma values; the designer checks the built app, as usual.

## What Changes

`sign-in-page` (`MODIFIED`, whole requirements):
- **"The form and its texts":** the subtitle is "Use the access token your admin gave you.", the text of node 522:14900, which replaces the spec's proposal. It shows in the compact view too.
- **"The compact view":** the subtitle is shown, and the logo block is 32 px above the form, not 24.
- **"The layout from 840 px":** the blocks of the card are 32 px apart, the field and the button 24 inside their group, and the canvas logo 44 px from the top.

No code changes: the code of #482 already does this.

## Capabilities

### Modified Capabilities

- `sign-in-page`: the three requirements above, whole. This change is archived after `sign-in-page`.
