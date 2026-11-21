## Why

In the chat composer the send button (arrow-up `IconButton`) looks active when the message box is empty: `.pl-icon-button:disabled` only changes the icon colour to `icon-subtle`, which is close to the placeholder (`text-subtle`). A person sees a filled-looking arrow next to the placeholder, and the tooltip says "Send" for a button that does nothing.

Finding in the code: `MessageBox` already sets `disabled={empty || busy}`, where `empty` is `value.trim() === ""`, and Enter is guarded the same way. The behaviour is right; the look and the tooltip are not.

Related: #523 (empty state of the chat panel). The "no source chosen" reason belongs to the draft work in #541 and #523 and is not part of this change.

## What Changes

- The send button is drawn like `Button` primary: `surface-inverse` fill, `icon-inverse` arrow, `surface-inverse-hover` on hover. Disabled it is `surface-inverse-disabled` with a muted arrow, `cursor: not-allowed`, no hover change, no press scale, no icon gesture. These are the colours of `.pl-button--primary:disabled` (`text-muted` on `surface-inverse-disabled`).
- The send button uses `aria-disabled="true"` instead of `disabled`, so it stays focusable and its tooltip can be read by keyboard. A click on it does nothing.
- While it is disabled the tooltip shows the reason, never "Send": "Type a request" when the message is empty, "Waiting for the answer" while a turn is running. The reason comes from one small function, so a later reason ("no source chosen") is one more case.
- The placeholder is not changed (`text-subtle` on `surface-default` keeps its contrast).
- No new IconButton variant: the look is on the existing `.pl-msgbox__send` class. No new token: `surface-inverse`, `surface-inverse-hover`, `surface-inverse-disabled`, `icon-inverse` and `text-muted` exist.

## Capabilities

### Modified Capabilities

- `chat-panel`: "Message box" (the send button's states and tooltip).

## Impact

`packages/design-system` (`Chat.tsx`, `styles/chat.css`, tests), `packages/storybook` (a story with enabled, hover, focus-visible and disabled in both themes), `docs/design-system.md`, `CHANGELOG.md`. No API change. `IconButton` is not modified: it already passes `aria-disabled` and `tooltip` through.

Archive after designer-texts-2026-11-19. "Message box" is modified from the text in that open change (`specs/chat-panel`, with its viewer paragraph and the scenario "A viewer", both unchanged here), which is not yet archived and is the current source.
