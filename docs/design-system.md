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
| `IconButton` | Icon-only action, 28 x 28. `aria-label` is required. `pressed` renders `aria-pressed` for toggles such as Edit. |
| `ShowQuery` | Opens the widget's query and source. `label` true: ghost Button with text; false: IconButton for narrow widgets (4 columns or fewer). |
| `WidgetShell` | The frame around every widget: header, body, and in some states a footer. It sets `--ring-offset` for the controls inside it. |

Not a catalog entry: the model never emits these, so they are not part of the dashboard description.

### Interaction

Hover and focus are CSS (`:hover`, `:focus-visible`), not props, so no ring appears after a click. Disabled is the native `disabled` attribute, changes colour only, never opacity, and does not react to hover. Application state is a prop (`pressed`, `selected`); a Figma variant that only describes interaction is CSS.

The focus ring is one shape: a 2 px gap in the colour of the surface behind the control, then a 4 px accent ring. The gap colour is the variable `--ring-offset`, which defaults to the canvas colour. A surface that is not the canvas sets it to its own fill: `WidgetShell` does (`--color-surface-default`), and a popover must set `--color-surface-popover`. Figma has two ring styles only because it cannot read the parent's fill.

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

Motion: the progress bar slides left to right (1.2 s) and the skeleton shimmer moves left to right (1.5 s, in step across the screen); with `prefers-reduced-motion` both stop.

## Tests

`pnpm --filter @paneloom/design-system test` runs the component tests and the drift test. The drift test fails, naming the variable, when a stylesheet uses a variable that the token CSS does not define; it checks a neutral fixture of the designer's token shape, and the newest export in the local, git-ignored `design-exports/` folder when it is there.
