## Why

The designer decided on 2026-11-20 that the `auth_unsupported` sentences the app shows since #310 are the right ones, not the ones in the spec. "Sign in with a password" reads without knowing plugin names, and the second advice is for a person who cannot change the database user. The tester pinned the spec's text as two `BUG` tests (`tester-mysql-connect-ui`); the spec follows the app now.

## What Changes

- `source-screens` (`MODIFIED`, whole requirement "The Connect dialog offers a database type"): the two sentences of the scenario "An authentication plugin that is not supported" become the app's (with the plugin name, and without it). No code changes.
- The same requirement is modified by `review-fixes-3` (the menu chooses the type, the scenario "Opened from the menu") and by `spec-text-corrections` (the "Type" label wording), which were written in parallel and each lack the other's change. This text joins both: the label wording of `spec-text-corrections` and the menu selection, the decided paragraph and the scenario of `review-fixes-3`. Archive it after both.
- The tester turns the two `BUG` tests into plain ones.

## Capabilities

### Modified Capabilities

- `source-screens`: the requirement named above, whole.
