## Why

The designer's answers on three loose ends of Choices and money:

1. A pin whose author is unknown reads "Set by a person", which sounds like a claim about someone. It should read "Set manually".
2. Copy for AI marks every line with "(AI)" or "(set by a person)". The text goes to another AI tool, where the two groups read better as two short sections with an instruction in each heading.
3. `€1,344,500.00` shows cents nobody needs on a large amount, while `€12.50` needs them. The rule belongs to the code: the model never picks it.

## What Changes

- **Badge text:** an unknown author reads "Set manually" (it was "Set by a person"). "Set by <name>" for a known author and "You" for the viewer's own pin stay.
- **Copy for AI:** the "Choices:" section is replaced by up to two groups, in this order, with these exact headings: "Set by the user (keep):" and "AI assumptions (check):". The rows are the same as the Choices rows; a pinned path puts a row in the first group, everything else in the second; no names; an empty group is left out; the period row stays out.
- **Money formatting:** a KPI value and a bar label show fraction digits only when the absolute value is under 1,000; a table currency column uses one format for the whole column; the line axis keeps its rule; an explicit `decimals` still wins. The KPI value gets a tooltip with the exact value, and the Query tab's Result row for a KPI shows it too.
- No prompt change (this is copy text and display code, not a model instruction), so no eval.

## Capabilities

### Modified Capabilities

- `copy-for-ai` (see `query-choices`): the grouping.
- `widget-inspector` (see `query-choices`): the fallback badge, the Result row.
- `number-formats` (see `source-currency`): the fraction-digit rules.
- `frontend-components`: a `KpiCard` value tooltip.

## Impact

- `packages/catalog` (`reading.ts`: a `choiceGroups` helper), `packages/backend/src/copy.ts` and its tests (unit and `copy.integration`), `packages/frontend` (`charts/format.ts`, `canvas/widgets.tsx`, `canvas/data-widgets.ts`, `canvas/query-tab.tsx`, `messages.ts`, tests), `packages/design-system` (`KpiCard` value tooltip, story, tests), `docs/ui.md`, `docs/api.md`, `CHANGELOG.md`.

## Out of scope

- K/M abbreviations (none by default); a per-widget switch for the digits (`decimals` already exists); changing the line chart's axis.
