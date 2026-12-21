## Why

People do not see what they can build from their source without leaving the field (designer, #1194). The start-screen idea cards show four ideas and the panel has nothing like them once a dashboard has widgets. The designer decided on an ideas menu: type "/" in the Ask AI field and pick a ready request from the source's schema, with no model call. Designs: Figma PTD-Components, "Dashboard & Ask AI", "Ask AI · ideas menu — screens (17 Dec)", panels A–F, light and dark.

## What Changes

- `chat-panel` (`ADDED`): "The ideas menu opens on \"/\"" (trigger rule), "The rows of the ideas menu" (sections, matching, no match), "Choosing from the ideas menu" (keys, what replaces the "/", no send), "Send follows Enter with the ideas menu", "The Ideas button" (and the placeholders), "Ideas come from the source, with no model call" (`suggestPrompts` option `all`, `GET …/suggestions?all=true`), "Ideas under a clarifying question with no options" and "Accessibility, themes and widths of the ideas menu".
- `dashboard-start-screen` (`MODIFIED`, whole "The describe step"): the placeholder is "Describe the dashboard you want, or type / for ideas" and the Ideas button sits with the source trigger.
- `form-components` (`ADDED`): `IdeasMenu`, the `SelectMenu` surface without its search row.
- `icon-catalogue` (`ADDED`): `LightbulbIcon`, an action icon.
- `controls` (`ADDED`): the `lightbulb` gesture, plus its row in `docs/design-system.md` and the `Motion / Icon gestures` story.

Not changed: the model's prompt, the answer's shape, the start-screen cards (still at most four), the API's default suggestions answer, stored data.

## Impact

`packages/model` (`suggestions.ts`), `packages/backend` (`api/chat.ts`), `packages/design-system` (`IdeasMenu`, `MessageBox`, `icons.tsx`, `icon-catalogue.ts`, `icon-motion.css`, stories), `packages/frontend` (panel, start screen), `docs/design-system.md`. Read-only toward the source: one schema read, no write path, no model call.
