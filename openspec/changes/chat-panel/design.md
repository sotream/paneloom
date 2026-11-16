## Context

`generate` builds a whole dashboard from one request and a source; `edit` replaces one widget from one instruction, with pinned fields restored; both validate with the catalog and store a version carrying the request text and actor. The model layer already has clarification answers. The inspector today sits beside the canvas at 1024 px and up (canvas shrinks by 400) and floats from 640 to 1023.

This follows the designer's text of round 7, point 5 (and 7 and 12 for motion), and the owner's answers to the open questions.

## Decisions

1. **Server-side conversation.** A table `dashboard_messages (id, dashboard_id, role, text, widget_id, version_id, actor_*, at)` with `ON DELETE CASCADE`. The model gets the last 12 turns, not the whole thread (a cap, listed in `docs/model.md`). The text of a user message is already visible to everyone who can open a dashboard (decision in `docs/security.md`); the panel says so under the box, next to the source, as Build does today. User messages sit on the right on `surface-sunken`.
2. **One turn, one outcome.** The model answers with exactly one of: `changes` (widgets to add or replace, validated as today), `clarify` (a question with 2-3 options, shown as buttons; the chosen answer is posted as a normal message), `message` (text only: cannot do that, or an answer about the dashboard), or `propose_remove` (widget ids; nothing is removed until the person clicks Apply). An invalid answer is repaired once, then shown as an error with Retry, as generate does.
3. **Empty dashboard is valid.** A dashboard with zero widgets is stored and shown with the panel and a prompt ("Describe the dashboard you want"). It may be saved, is listed with an empty thumbnail and can be deleted (owner's answer). The catalog may need a small validator change: checked in task 1.1.
4. **Source on a new dashboard.** The first panel state is a source select (the last used one preselected), suggestions based on the source's columns and the message box. The source cannot change after the first version.
5. **Scope.** The panel reads the selected widget from the canvas (a click on the widget body, Show query or Edit) and shows it as a chip above the box ("Sales by category ×"). The request carries `widgetId` when scoped; the server then runs the edit path (one widget replaced, pins restored, `restored` reported) and refuses any other change with `message`. Without it the model may touch any widgets, but a pinned field still cannot change (the same restore rule applies to each replaced widget).
6. **Changed widgets are shown.** An AI answer shows its steps (a pulsing dot, then a check), a summary of the changes (one row per widget, by title) and "Undo" for the whole turn (one version back, as "Undo last change" does today). Hovering a summary row highlights that widget on the canvas; the changed widgets also get the short `accent-wash` highlight (the `widget-animations` highlight), which is separate from selected.
7. **Layout.** The panel is on the left, 340 px wide, beside the canvas, from 1024 px; the inspector is on the right. Collapsed the panel is a 48 px strip with an icon (`slow`, `standard`). The canvas keeps at least 960 px when it can. If panel + inspector would leave the canvas under 960 px, the inspector overlays with `shadow-popover` (floating, no scrim, not modal), and the panel stays. Under 1024 px the panel is a sheet opened by a button and closed on send; the existing phone rules stay.
8. **Accessibility.** The panel is a `complementary` region named "Ask AI", after its header; the conversation is a log (`role="log"`, `aria-live="polite"`); the box is a labelled textarea, Enter sends, Shift+Enter adds a line; Escape in the box does not close the panel. The collapse button has `aria-expanded`.
9. **Refine and Build go away.** The inspector's Edit tab keeps its manual Settings; its Refine field is removed (the panel does that); the widget's History stays. The Build form is removed; `#/dashboards/new` is the empty dashboard.

## Risks

- A new prompt and a new answer shape: it needs eval cases and a billed run before it ships (owner's OK, cap and model per `docs/model.md`). Until it passes, the old `generate` and `edit` routes stay unchanged and the chat route is not wired.
- Conversation text grows without bound: a cap of 500 messages per dashboard, older ones are dropped from the model's view first and then from the table.
- Two people chatting at once on one dashboard: a turn carries the version it was based on; a stale base answers `409 version_changed` and the panel offers to retry on the new version.

## Decisions of the owner

- An empty dashboard may be saved if the person leaves without a message; it is listed and can be deleted. Decided.
- One thread per dashboard, not per person. Decided.
- Removing widgets by chat goes through an Apply step. Decided.

## Motion

- A message appears with a fade plus a 4 px rise (`motion-duration-base`, `enter`). The step dot pulses until the step is done, then shows a check.
- The panel collapses and opens in `slow`, `standard`; the canvas widens with it. Under reduced motion the width changes at once and the content fades in at `fast`; the dot pulses by opacity only; the rise is dropped, the fade stays.
