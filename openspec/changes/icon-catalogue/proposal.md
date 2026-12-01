## Why

Issue #734 (designer decision of 27 Nov): the same icon is still in one place and has its gesture in another. Seven design-system components (`CopyButton`, `DataTable`, `Delta`, `Menu`, `ShowQuery`, `ThresholdMeter`, `WidgetShell`) and the `IconButton` story import `lucide-react` directly instead of `icons.tsx`, so a Lucide icon can be drawn without the gesture rules of `icon-motion.css`, and nothing says which icons exist, what they mean and how they move.

Four of the seven already put a `pl-gesture--*` class on a raw Lucide icon (`CopyButton`, `Menu`, `ShowQuery`, `WidgetShell`'s Retry), which works only because the class is spelled by hand at the call site. `Delta`, `DataTable` and `ThresholdMeter` draw status icons that are not controls.

## What Changes

- `icons.tsx` is the one source of icons. New components there: `EllipsisIcon`, `CodeIcon`, `RotateCwIcon` (gesture icons that the four components above drew from Lucide), and the still status icons `TrendUpIcon`, `TrendDownIcon`, `TrendFlatIcon` (Delta), `SortedAscIcon`, `SortedDescIcon` (the sorted column header) and `CircleDashedIcon` (the hint line of a widget state). `CopyIcon` gets the `copy` gesture it already has in `CopyButton` (it had none in the Share dialog's list, where it sits outside a control, so nothing moves there).
- Every direct `lucide-react` import in `packages/design-system/src` and the `IconButton` story goes through those components. Class names, sizes and the DOM stay the same; the stories' pencil and bin now have their gesture.
- A test fails, naming the file, on a direct `lucide-react` import outside `icons.tsx` in `packages/design-system/src`, `packages/frontend/src` and `packages/storybook`. Test files may import it to compare with the original icon.
- `ICON_CATALOGUE` (`icon-catalogue.ts`): for each icon of `icons.tsx` its Lucide name, its kind (`action`, `toggle`, `status`) and its gesture in one line. A test fails for an icon without an entry, an entry without an icon, and a kind that disagrees with what the component renders.
- The Storybook page `Foundations / Icons`, built from the exports of `icons.tsx` and `ICON_CATALOGUE`, with the gesture live on hover and focus, in both themes.
- `docs/design-system.md`, `CHANGELOG.md`.

## Capabilities

### New Capabilities

- `icon-catalogue`: one source of icons, the guard against direct imports, the catalogue and its page.

### Modified Capabilities

- `form-components`: "Access icons" (`CopyIcon` has the `copy` gesture; the others stay still).

## Impact

`packages/design-system` (`icons.tsx`, new `icon-catalogue.ts`, `index.ts`, `CopyButton`, `DataTable`, `Delta`, `Menu`, `ShowQuery`, `ThresholdMeter`, `WidgetShell`) and its tests; `packages/storybook` (`IconButton.stories.tsx`, new `Icons.stories.tsx`, the story-coverage list); `docs/design-system.md`, `CHANGELOG.md`. No change to the frontend (it has no direct import), the backend or the tokens. `lucide-react` stays a dependency of the design system; the Storybook package no longer imports it, so its own dependency entry is removed.
