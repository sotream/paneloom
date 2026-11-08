# Design system

Reference for `@paneloom/design-system` (`packages/design-system`): the React components the renderer and the app use. The designer owns the look; the components are a translation of her Figma file, and every colour, size, radius, space, text style and ring comes from the token variables (see [Tokens and themes](catalog.md#tokens-and-themes)). No value is written twice.

## Using it

```ts
import { Button, IconButton, ShowQuery, WidgetShell } from "@paneloom/design-system";
import "@paneloom/design-system/styles.css"; // after the token CSS, which defines the variables
```

The stylesheet needs the token CSS loaded first. The light theme is `:root`, the dark theme follows `data-theme="dark"` or the visitor's system setting; no component has a dark rule of its own.

## Components

| Component | What it is |
| --- | --- |
| `Button` | Text action. `variant`: `primary` (the one main action of a group), `secondary` (everything else with a frame), `ghost` (quiet, neutral). `size`: `m` 32 px (widget body, popovers) or `s` 28 px (widget header, filter bar, chart footers). Optional leading `icon`. Label: sentence case, verb first, three words at most. |
| `IconButton` | Icon-only action, 28 x 28. `aria-label` is required and is shown in a `Tooltip`. `pressed` renders `aria-pressed` for toggles such as Edit. |
| `Tooltip` | A short text above its one child: after 500 ms of hover, at once on keyboard focus, closed on leave, blur and Esc. `role="tooltip"`, `aria-describedby` on the child, no arrow, 24 px high, at most 240 px wide. Empty text renders nothing. |
| `ShowQuery` | Opens the widget's query and source. `label` true: ghost Button with text; false: IconButton for narrow widgets (4 columns or fewer). |
| `KpiCard` | The body of a widget: one value, then the change against the previous period (`Delta`) or a `ThresholdMeter`, and in the default form a `Sparkline`. It fills the shell body and never formats or fetches. |
| `WidgetShell` | The frame around every widget: header, body, and in some states a footer. It sets `--ring-offset` for the controls inside it. |

Not a catalog entry: the model never emits these, so they are not part of the dashboard description.

### Interaction

Hover and focus are CSS (`:hover`, `:focus-visible`), not props, so no ring appears after a click. Disabled is the native `disabled` attribute, changes colour only, never opacity, and does not react to hover. Application state is a prop (`pressed`, `selected`); a Figma variant that only describes interaction is CSS.

The focus ring is one shape: a 2 px gap in the colour of the surface behind the control, then a 4 px accent ring. The gap colour is the variable `--ring-offset`, which defaults to the canvas colour. A surface that is not the canvas sets it to its own fill: `WidgetShell` does (`--color-surface-default`), and a popover must set `--color-surface-popover`. Figma has two ring styles only because it cannot read the parent's fill.

### KpiCard

| Prop | Meaning |
| --- | --- |
| `value` | The number as text, formatted by the caller (`format`, `unit`, `decimals`). Never coloured, one line, truncates. |
| `variant` | `default`: big value (`kpi-xl`) and a sparkline. `compact`: smaller value (`kpi-m`), no sparkline. |
| `current`, `previous`, `polarity` | For the change. `polarity` is `higher_is_better`, `lower_is_better` or `neutral` (default): churn going down is favourable. |
| `comparison` | Text for the previous period, for example "vs Sep". |
| `threshold` | `{ limit, max?, unit?, limitText? }`: shows a `ThresholdMeter` instead of the change; needs `current`. The track runs from 0 to `max`: default 100 for the unit `%`; for any other `unit`, `max` is required. A value over `max` stops at 100 % and stays above. |
| `series`, `note` | The sparkline's values (`null` is a missing value: the line breaks) and a note beside the change, for example "no data Aug". |

The component computes everything it shows from these numbers. The change is `(current - previous) / |previous|`, one decimal, signed. No previous period shows "No comparison". A previous of 0 has no percentage, so the signed absolute change is shown with `unit` (for example "+12 vs Sep"). A change under 0.5 % is flat: grey, a right arrow, still signed. Otherwise the colour says good or bad by `polarity` and the arrow says the direction; with polarity `neutral` the colour is grey and the arrow is up or down. The meter is above the limit only when `current` is greater than `limit`; the threshold colour appears only then, and the words say the same. `Delta`, `Sparkline` and `ThresholdMeter` are exported for other components (a table cell uses `Delta` with `showComparison={false}`).

Sizes: the height gives the variant (2 rows `compact`, 3 rows `default`), the width is 3 or 4 columns and 4 is the same card, wider. There is no 2x2.

The pure rules are exported as `computeDelta`, `computeMeter` and `sparklineGeometry`.

### WidgetShell

`state` comes from the query lifecycle and is taken as given; the model only ever sets `low_confidence`. `selected` is a boolean that combines with any state.

| State | Body | Footer |
| --- | --- | --- |
| `ready` | the one catalog component given as `body` | none |
| `loading` | progress bar, "Running query" with `elapsed` | none |
| `assembling` | skeleton block; the header shows a skeleton period and no actions | progress: `progress.status`, `progress.current`, `progress.step` |
| `error` | "Query failed", `errorCode` and `errorMessage` as given | Retry |
| `slow` | progress bar, "Still running" with `elapsed` | Cancel query |
| `empty` | "No rows for this period" and `emptyDetail` | Widen to last 90 days |
| `low_confidence` | the body, in a dashed frame | the `hint`: the assumption the model made |

The shell prints the error strings it is given and never builds them from an error. Size comes from the container; `columns` only chooses the Show query form. Show query is always in the header, never in the footer.

Accessible parts: the title is a heading, level 2 by default and 2 to 4 through `titleLevel`, with the same look. `showQueryLabel` and `editLabel` set the accessible names of the two header buttons (defaults "Show query" and "Edit"), so several widgets on a page can be told apart; `queryOpen` sets `aria-expanded` on Show query (no attribute when not given); `queryDisabled` shows Show query disabled instead of leaving it out (`hasQuery` false still leaves it out). The error state's message block has `role="alert"`; no other state does. `ShowQuery` takes `ariaLabel`, `expanded` and `disabled` in both forms.

Motion: the progress bar slides left to right (1.2 s) and the skeleton shimmer moves left to right (1.5 s, in step across the screen); with `prefers-reduced-motion` both stop.

## Storybook

`pnpm storybook` starts the dev server on `http://127.0.0.1:6006` (loopback only, no browser opened); `pnpm build-storybook` writes a static site to `packages/storybook/storybook-static/` (git-ignored, not published). Both come from the development-only package `@paneloom/storybook`, which nothing depends on and the image does not contain; `pnpm build` skips it and CI does not run it.

- Stories live in `packages/storybook/stories/`, one file per exported component, showing each state. A test fails when a component of `packages/design-system/src/index.ts` has no story file. `computeDelta`, `computeMeter` and `sparklineGeometry` have no story of their own.
- Themes: the toolbar switches light, dark and side by side through the `data-theme` attribute; the first view follows `prefers-color-scheme`. The token CSS is built from `packages/catalog/tokens/export` in `packages/storybook/.storybook/main.ts`, and `styles.css` and the fonts come from the source of the design system. Stories use token variables only (a test rejects colour literals, `font-family` and URLs).
- Each story has a `parameters.design.figma` field with the Figma frame name, shown as a caption. Frame links are not committed yet.
- Offline and private: telemetry, crash reports and update notices are off in `.storybook/main.ts` and in both scripts (`STORYBOOK_DISABLE_TELEMETRY=1`, `--disable-telemetry`); no addon is installed; after `pnpm install` neither command needs the network.

## Tests

`pnpm --filter @paneloom/design-system test` runs the component tests and the drift test. The drift test fails, naming the variable, when a stylesheet uses a variable that the token CSS does not define; it checks a neutral fixture of the designer's token shape, and the newest export in the local, git-ignored `design-exports/` folder when it is there.

## Fonts

`styles.css` imports `fonts.css`, which declares Geist and Geist Mono (variable `woff2`, weights 100 to 900, `font-display: swap`) from the package's own `src/fonts/` folder; nothing is loaded from the network. The files come unchanged from the npm package `geist` 1.9.0 (SIL OFL 1.1); the licence text, the source and the SHA-256 of each file are in `packages/design-system/src/fonts/`. A test keeps the declared families equal to the family names in the typography tokens and the files equal to the recorded checksums.
