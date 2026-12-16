## Why

#1075 shipped with two defaults the designer then overruled (her answers are on the issue, posted before the merge): the logo on the dark sign-in canvas kept `text-default`, and the compact sign-in card drew the logo 20 px high. Her rule: wherever `Logo` is drawn, the word is `icon-muted` and the full logo is 28 px high.

## What Changes

- The logo on the dark sign-in canvas: word `icon-muted` (`#B9B6AE`), not `text-default`.
- The logo in the compact sign-in card: 28 px high, not 20 px.
- `Logo` requirement states the rule once for every place it is drawn (top bar, card, canvas).
- Tests that pin the old values change with it (see tasks).

## Capabilities

### Modified Capabilities

- `sign-in-page`: "The layout from 840 px", "The compact view", "The Logo".

## Impact

`packages/frontend/src/screens/sign-in/sign-in.css`, the Storybook `Logo` story text, and the tests listed in `tasks.md`. `app-navigation` already says 28 px and `icon-muted`; unchanged.
