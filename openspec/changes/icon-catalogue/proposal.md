## Why

Issue #734 (designer decision of 27 Nov): the same icon is still in one place and has its gesture in another. Seven design-system components (`CopyButton`, `DataTable`, `Delta`, `Menu`, `ShowQuery`, `ThresholdMeter`, `WidgetShell`) and the `IconButton` story import `lucide-react` directly instead of `icons.tsx`, so a Lucide icon can be drawn without the gesture rules of `icon-motion.css`, and nothing says which icons exist, what they mean and how they move.

Four of the seven already put a `pl-gesture--*` class on a raw Lucide icon (`CopyButton`, `Menu`, `ShowQuery`, `WidgetShell`'s Retry), which works only because the class is spelled by hand at the call site. `Delta`, `DataTable` and `ThresholdMeter` draw status icons that are not controls.

## What Changes

- `icons.tsx` is the one source of icons. New components there: `EllipsisIcon`, `CodeIcon`, `RotateCwIcon` (gesture icons that the four components above drew from Lucide), and the still status icons `TrendUpIcon`, `TrendDownIcon`, `TrendFlatIcon` (Delta), `SortedAscIcon`, `SortedDescIcon` (the sorted column header) and `CircleDashedIcon` (the hint line of a widget state). `CopyIcon` gets the `copy` gesture it already has in `CopyButton` (it had none in the Share dialog's list, where it sits outside a control, so nothing moves there).
- Every direct `lucide-react` import in `packages/design-system/src` and the `IconButton` story goes through those components. Class names, sizes and the DOM stay the same; the stories' pencil and bin now have their gesture.
- The password eye moves into `icons.tsx` as the one `EyeIcon` (`shown`: the slash drawn or erased); `PasswordField` uses it, with the same markup. `EyeOffIcon` is removed (it was unused; Lucide `eye-off` has a broken outline, decision of 21 Nov). A second guard: no icon is drawn as an inline `<svg>` in `packages/design-system/src` or `packages/frontend/src` outside `icons.tsx`, with a short list of justified exceptions (the logo, two charts, the layout thumbnail, `TableChartIcon`, the sign-in threads). The two Lucide icons that `query-tab.tsx` inlined (`download`, `chevron-down`) are `DownloadIcon` and `ChevronDownIcon` from `icons.tsx`; the Query tab's chevron and Export buttons now play the gestures of those icons on hover. The sort-direction button of the Edit tab passes `quietAfterPress`.
- A test fails, naming the file, on a direct `lucide-react` import outside `icons.tsx` in `packages/design-system/src`, `packages/frontend/src` and `packages/storybook`. Test files may import it to compare with the original icon.
- `ICON_CATALOGUE` (`icon-catalogue.ts`): for each icon of `icons.tsx` its Lucide name, its kind (`action`, `toggle`, `status`) and its gesture in one line. A test fails for an icon without an entry, an entry without an icon, and a kind that disagrees with what the component renders.
- The Storybook page `Foundations / Icons`, built from the exports of `icons.tsx` and `ICON_CATALOGUE`, with the gesture live on hover and focus, in both themes. A toggle card is the real control (Sun and Moon with the turn-in, the eye shown and hidden, Pin and PinFilled, SortAsc and SortDesc) and switches on click; after a press its gesture does not replay.
- `docs/design-system.md`, `CHANGELOG.md`.

## Capabilities

### New Capabilities

- `icon-catalogue`: one source of icons, the guard against direct imports, the catalogue and its page.

### Modified Capabilities

- `form-components`: "Form icons" (`EyeIcon` is the eye with its slash; no `EyeOffIcon`) and "Access icons" (`CopyIcon` has the `copy` gesture; the others stay still).

## Impact

`packages/frontend` (`canvas/query-tab.tsx`, `canvas/settings.tsx`) and `packages/design-system` (`icons.tsx`, `PasswordField.tsx`, new `icon-catalogue.ts`, `index.ts`, `CopyButton`, `DataTable`, `Delta`, `Menu`, `ShowQuery`, `ThresholdMeter`, `WidgetShell`) and its tests; `packages/storybook` (`IconButton.stories.tsx`, new `Icons.stories.tsx`, the story-coverage list); `docs/design-system.md`, `CHANGELOG.md`. No change to the frontend (it has no direct import), the backend or the tokens. `lucide-react` stays a dependency of the design system; the Storybook package no longer imports it, so its own dependency entry is removed.
