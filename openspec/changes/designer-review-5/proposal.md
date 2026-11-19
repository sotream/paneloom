## Why

The designer's Figma file of 19 November has five additions marked new for code: three role-only empty pages, two new `WidgetShell` variants (`highlighted` and `peek`), the 28 px account button, "Added" in `text-muted` in the Ask AI summary, and relative time by the 18 November rule. Most of this is already in the code. This change records what is drawn, fixes the places where the code differs, and adds the one new visual, `peek`. Merged and unarchived changes are not edited, so each change to an existing requirement is a MODIFIED delta that gives the whole requirement text.

## What changes

1. **Empty pages without a button.** The texts of `dashboards-no-data`, `dashboards-viewer` and `sources-no-access` are already in the code (`review-fixes-3`, `review-fixes-3-corrections`). Two tiles change to match Figma:
   - `dashboards-no-data`: the tile icon becomes `database` (it is `layout-grid` today, `Dashboards.tsx:143`).
   - `sources-no-access`: a 48 px tile with the `database` icon, and no animated P (today: the animated P and no tile, `Sources.tsx:188-207`).
   The design-system `EmptyState` stays as it is (`icon`, `heading`, the line, optional `actions`). It gets no `page` prop: the variants are stories. Owners: `app-navigation` "Empty pages" and `source-screens` "The empty Sources page", both from the unarchived `review-fixes-3-corrections`.
2. **`peek`, new.** While the pointer is on, or keyboard focus is in, a chat summary row about a widget, that widget gets a 2 px `border-strong` border. Today the hovered row holds the `accent-wash` instead (`canvas/index.tsx:101-104`, `useHighlight`'s `held`). `WidgetShell` gets a boolean `peek` prop. The border ladder goes into the spec: default, hover, peek, selected. The living "Selection" text still describes the accent border and `open-ring` that the 17 Nov decision replaced. Owners: `widget-shell` "Selection" (living) and the new "Peek"; `chat-panel` "The conversation" (from the unarchived `review-fixes-3`).
3. **`highlighted`.** This is the wash after a chat change: `accent-wash` over the body, in at `base`, held 1200 ms, out at `slow`. It is already built as `WidgetShell` `highlight` (`in`/`out`) and matches the living `widget-animations` "Highlight of a changed widget". What changes is that a hovered row no longer shows the wash (item 2). The requirement text does not change.
4. **Account button 28 px.** The code already has it: `.pl-account` is `--size-control-s` (28 px). The requirement gets the measures so that a layout check can pin them. Owner: `app-navigation` "Account menu" (from the unarchived `app-shell`).
5. **"Added" in `text-muted`.** The code already has it (`.pl-summary__action`). It goes into the requirement's scenario. "Changed" is `text-subtle` in Figma: see WAITING in `design.md`.
6. **Relative time, 18 Nov rule.** `relativeTime` (`packages/frontend/src/messages.ts:202-217`) already follows it. What changes now:
   - The rule also covers an alert's check time ("checked 4 min ago", `alerts-ui`).
   - The design system's own examples change from "now" to the rule's words: `DashboardCard.tsx:23` doc comment, `shell-components.test.tsx:181-183,202`, `DashboardCard.stories.tsx:45`.
   Owner: `app-navigation` "Relative time" (from `review-fixes-3-corrections`).

## Capabilities

### Added Capabilities

None. The new requirement "Peek" is added to the existing `widget-shell`.

### Modified Capabilities

- `app-navigation`: "Empty pages", "Account menu", "Relative time".
- `source-screens`: "The empty Sources page".
- `widget-shell`: "Selection" (MODIFIED), "Peek" (ADDED).
- `chat-panel`: "The conversation".

## Impact

- **Design system:** `WidgetShell.tsx` (`peek`), `styles/widget-shell.css`, stories of `WidgetShell`, `EmptyState`, `AppNav` and `Chat` in both themes, `DashboardCard.tsx` doc comment, `docs/design-system.md`. The designer reviews this pull request.
- **Frontend:** `canvas/index.tsx`, `canvas/motion.ts`, `screens/Dashboards.tsx`, `screens/Sources.tsx`, `docs/ui.md`.
- **Tests:** the implementer's own tests are updated. Tester files are not edited; the lines that change are listed in `tasks.md`.
- **Unchanged:** API, store, prompt and tokens.
