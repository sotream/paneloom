## 1. Design system

- [x] 1.1 `Chat.tsx`: `aria-disabled` instead of `disabled` on the send button; `onClick` does nothing while it is disabled; `sendDisabledReason(state)` returns the tooltip text ("Type a request" for an empty message, "Waiting for the answer" while `busy`; empty first when both hold)
- [x] 1.2 `styles/chat.css`: `.pl-msgbox__send` enabled, hover, focus-visible and `[aria-disabled="true"]` rules with existing tokens only; the hover and press rules exclude `[aria-disabled="true"]`
- [x] 1.3 Story `Chat / MessageBox send button`: enabled, hover, focus-visible, disabled, in light and dark; the Storybook accessibility and `storybook.test.ts` checks pass
- [x] 1.4 Tests: `chat.test.tsx` (the scenarios above, whitespace only, busy, Enter, click), `icon-gestures.test.tsx` (no gesture with `aria-disabled`), the CSS test that reads the rules; `drift.test.ts` and `contrast.test.ts` pass

## 2. Docs

- [x] 2.1 `docs/design-system.md` (`MessageBox` row and the disabled paragraph), `CHANGELOG.md`
- [x] 2.2 `pnpm check`
