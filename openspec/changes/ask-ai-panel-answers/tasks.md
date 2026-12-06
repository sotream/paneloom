Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change and no billed run. This is part 2 of 3 of #867; the three can be built in any order.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation

- [x] 2.1 Backend: `PUT /api/v1/dashboards/:id` takes `appliesMessageId` (a `propose_remove` message of that dashboard with no `version`; else `400` `invalid_request`), sets the message's `version` to the new version in the same transaction; `GET .../chat` returns it; the API document and `api-contract` test follow. `pnpm -r typecheck`.
- [ ] 2.2 Design system, icons: `FunnelIcon` (Lucide `funnel`, status) in `icons.tsx` and `ICON_CATALOGUE`. `pnpm -r typecheck`.
- [ ] 2.3 Design system, `ChatChangeRow`: borderless row, 24 high with 2 px above and below and no gap (`min-height: 24px` and no padding if there is no 2 px token), with the type icon (`hash`, `chart-line`, `chart-bar`, `table-2`, `funnel`, `layout-grid`), title `body`, action word `label` `text-muted`, optional assumption line (`caption`, `text-muted`, two lines), `inert` state (no hover, no focus stop, no click), `onActivate` for click and Enter, hover and focus `surface-hover`, radius `control`, 6 px wider by negative margin, focus ring; class stays `.pl-summary__row`; stories. `FilterTrigger` gets `peek` (2 px `border-control`). `pnpm -r typecheck`.
- [ ] 2.4 Design system, the answer: the rhythm 10 / 6 / 24, the repair line (`caption`, `text-subtle`) and the two notes after it ("Looked at N of M tables", the pinned-fields line; `caption`, `text-subtle`, no icon), the actions line ("Version N" `label` `text-muted` as a text button, Undo as ghost `IconButton` `undo-2`, "Version N · Undone" after Undo), the removal button, `ChatOptions` wrapping; remove `ChatSteps` from settled answers. `pnpm -r typecheck`.
- [ ] 2.5 Frontend: `chat/model.ts` (lower-case action words; rows carry the live assumption and `inert`; no `stepsOf` for settled answers), `chat/panel.tsx` (the order text, rows, repair line, the two notes, actions line; repair line for `changes` only; the notes moved out of the answer text; "Undone" in place of Undo; "Remove N widgets" under the latest answer only, none on older proposals; after Apply "removed", inert, "Version N" and Undo; the `PUT` with `appliesMessageId`; the placeholder "Or type your answer" under an open question; "Version N" opens the Version history). `pnpm -r typecheck`.
- [ ] 2.6 Canvas: `peek` in every state of a widget (the `low_confidence` case), the Filter peek on `FilterTrigger`, a click or Enter on a row scrolls to the widget (`block: "nearest"`, `auto` under reduced motion) and holds the peek about 1 s without selecting it. `pnpm -r typecheck`.
- [ ] 2.7 `docs/design-system.md`, `CHANGELOG.md`; `pnpm check`; look for orphaned `cli.js serve` processes after the run.

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 Answer layout: order text, rows, repair line (only `changes` with `repaired`), "Looked at N of M tables", the pinned-fields line (`caption`, `text-subtle`, that order), actions line; no steps; rhythm 10 / 6 / 24 (computed gaps); the bubble `surface-sunken`; the AI text has no frame.
- [ ] 3.2 Rows: the six icons and their colour; action words in lower case; the assumption line for a `low_confidence` widget (two lines at most, no warning colour); row 24 px high with 2 px padding and no gap, hover and focus fill, radius and the 6 px widening with the text not moving.
- [ ] 3.3 Peek: hover and focus peek in every state including `low_confidence` and `Filter`; click and Enter scroll and hold about 1 s and do not select (no chip, no inspector); an inert row after Undo reacts to nothing.
- [ ] 3.4 Actions line: "Version N" opens the Version history; Undo as an icon button `undo-2` with tooltip "Undo", on the latest change only, absent for a viewer; after Undo "Version N · Undone" in `label` `text-muted` with no Undo button and the rows live again.
- [ ] 3.5 Clarify and removal: options wrap; the placeholder; "Remove N widgets" under the latest answer only, secondary, no Dismiss; after pressing it "removed", inert rows, "Version N" and Undo; the same after a reload; the `PUT` with `appliesMessageId` stores the version, a wrong id is `400`, a conflict leaves the message without `version`.
- [ ] 3.6 Run the browser suites with A11Y_BROWSER set; `pnpm -r typecheck`; look for orphaned `cli.js serve` processes.
