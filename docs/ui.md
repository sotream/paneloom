# The app (frontend)

`packages/frontend` is a React 19 single-page app. The backend serves the built files at `/` (see
`STATIC_DIR` in `docs/configuration.md`) and the app talks to `/api/v1` and, to learn how people sign in, `/auth/config` (`docs/api.md`). There is no
router library: routes are hash links, so the server needs no fallback route.

## Screens

| Route | Screen |
| --- | --- |
| (sign-in) | in `token` mode a token field (the token lives in `sessionStorage` under `paneloom.token`, per tab); in `oidc` mode one button, "Sign in with <provider>", a link to `/auth/login` |
| `#/build` | pick a source, describe the dashboard, build; first run says "Your dashboard will appear here." |
| `#/build/<id>` | a stored dashboard on the canvas |
| `#/dashboards` | list and delete dashboards |
| `#/sources` | list, connect PostgreSQL, upload CSV, delete |
| `#/sources/<id>` | tables and columns; sample values only when asked |
| `#/settings` | where your data goes, sample values, columns to hide (an admin changes them; others see them) |
| `#/access` | admin only: API tokens, created with a role and an optional expiry; the value is shown once in a dialog |

Every screen has one `main`, one `h1` (it takes focus after a route change), the `nav` "Main" and a
"Skip to content" link. Under 640 px the navigation collapses behind a "Menu" button.

## Roles

The app reads the role from `GET /api/v1/session` and hides what the role would be refused (the server decides in any case; a `403` shows a fixed sentence). A `viewer` has no Build link and no way to build, edit with AI, delete, connect or change anything; an `editor` also builds, edits and deletes dashboards; an `admin` also manages sources, settings and tokens, and sees the Access link. Until the session has answered, the role is unknown and nothing is hidden, except the Access screen, which asks for nothing before the role is known to be admin. With a cookie session (`oidc` mode) the app sends `x-paneloom-csrf` on changes, keeps that value in memory only, and Sign out goes to `/auth/logout`.

## States of the canvas

Each widget shows its own state: loading (skeleton), ready, empty, truncated ("Showing the first N rows"),
error with "Retry", slow ("Still running..." with "Cancel"), cancelled, low confidence (confidence below
0.6). The build screen adds: building (with "Cancel"), clarification (a question with 2 to 4 options, at
most twice), partial ("Some widgets could not be built") and failed. Widgets run one request each, at most 4
at a time, in layout order. Filters narrow rows in the browser, only in targets that have a column with the
filter's alias. "Show query" shows the SQL of the last successful run; "Edit with AI" changes one widget and
"Undo last change" reverts to the version before it (kept until you leave the screen).

The line chart is plain SVG with a "Show as table" toggle (there is no design-system line chart yet). Text from the model or the data is always rendered as
text, never as HTML. Failures show fixed sentences (`src/messages.ts`); raw server text, URLs and SQL never
reach the screen except the SQL of a successful run in the query view.

The widget frame is the design-system `WidgetShell` and the KPI body is the design-system `KpiCard`.
State mapping: no result yet or loading is `loading`; loading for 3 s or more is `slow` ("Cancel query");
error is `error` with the code and sentence below; ready with confidence below 0.6 is `low_confidence` (the
shell hint carries the cue); ready otherwise is `ready`. The shell has no cancelled state, so a cancelled
widget is `ready` with "Cancelled." and "Retry" as its body. "Show query of <title>" is disabled until a
result exists and carries `aria-expanded`; "Edit <title> with AI" is shown to editors. The KPI card reads its rows in time
order, oldest first, when the query has a dimension with a time bucket (whatever order the query returned them in; without one, in the order returned). It gets the
last row as `current`, the row before it as `previous` and the numeric values as the sparkline series (two
rows or more). `polarity` is the widget's and the change is neutral when it is unset; the comparison label is not set because the widget props do not carry one.

The bar chart and the table are the design-system `BarChart`, `DataTable` and `DataNote`; the mapping is the pure
module `src/canvas/data-widgets.ts`. Rows are read as the run returned them, after the canvas filters.

- Bar chart: the category is the one dimension, the value the first measure, formatted with `yFormat`. `value_desc` (default) sorts
  largest first and keeps `top` (7 when unset) with `foldOther`; a `summable` widget sums the rest into one "Other · M categories" row,
  last. `natural` keeps the order of the query and folds and cuts nothing, with no note. The note says "Top 7 of 16 categories; the rest
  summed as Other" (summable) or "Top 7 of 16 categories", with "Show all"; after it, "All 16 categories, largest first" with "Show top 7".
  There is no "Show as table" for it: each bar is a list item "category, value" and the full result is in "Show query".
- Table: headers are the column `label`. Cells by column type with the catalog formats and no unit; `date` uses the bucket of its dimension;
  a missing value is a dash. A `delta` cell gets `{ current, previous }` from its `field` and `previous` columns (a missing previous shows no
  comparison). A cell of the `threshold` column is marked only when strictly above or below `value`. A header click sorts every fetched row
  (`nextSort`, `sortRows`, missing values last; a delta sorts by `current - previous`). The body is measured with `ResizeObserver` and
  `visibleRowCount` rows are shown (all while the height is unknown). The note is always shown: "7 of 25 rows · sorted by MRR, $, highest first".
  "Show all" shows every row and the body scrolls inside the widget; "Show fewer" goes back. There is no pager.
- The sort and "Show all" are `useState` of the widget: not saved in the dashboard (no version, no "Undo last change"), not sent to the
  backend, not in the URL, `localStorage` or `sessionStorage`. They are lost on reload and when the widget's props change; a filter does not reset them.
- The empty, loading, error and truncated states are those of the shell and the canvas, as before.

## Widget error codes

A widget that fails to run shows a short code beside a fixed sentence, never raw error text
(`widgetErrorCode` in `src/canvas/error-codes.ts`). Any code not in the list, or none, is `E_UNKNOWN`.

| Code | Backend code | Sentence |
| --- | --- | --- |
| `E_QUERY_TIMEOUT` | `query_timeout` | The query took too long. |
| `E_SOURCE_UNREACHABLE` | `source_unreachable` | The data source could not be reached. |
| `E_QUERY_REJECTED` | `query_rejected` | This query can't be run on the source as it is. Try editing the widget. |
| `E_RATE_LIMITED` | HTTP 429 | Too many requests. Wait a moment and try again. |
| `E_UNKNOWN` | anything else | This widget could not load. |

## Theme and contrast

The colours, spacing, type and layout variables are the designer's tokens (`packages/catalog/tokens/export/`), turned into CSS at build time for the light theme and the dark theme (by `prefers-color-scheme`, or `data-theme`). The frontend defines no colour, type or space value of its own, and its stylesheets use only variables that exist in the export; `test/theme.test.ts` fails and names a variable that does not. The design-system stylesheet and the self-hosted Geist fonts are loaded once in `src/main.tsx`. The dialog scrim is the one literal colour, because the export has no token for it.

`test/theme.test.ts` also checks that text on a surface has at least 4.5:1 contrast in both themes, for the pairs `text-default`, `text-muted` and `text-subtle` on the canvas and the default surface, `accent-text` on both, `text-on-accent` on `accent-fill`, `status-error` on both surfaces, and the favourable and threshold data colours on the default surface. Links in the main navigation use `text-default`; only the active tab has the accent fill. A failing pair is reported by token names, to the designer, not fixed in code. Borders use `border-strong` on controls (1.9:1 on the canvas in the light theme, below the 3:1 that WCAG asks of a control boundary: reported to the designer) and `border-default` for dividers.

Chart series use `--data-series-1` to `--data-series-5` and are also told apart by pattern and legend, so colour never
carries meaning alone.

## Security rules for the build

- No request leaves the origin. The built files hold no URL except XML namespace constants and React's
  error-decoder text (strings, never requested); `test/build.test.ts` enforces this.
- The page is served with a strict CSP: `default-src 'none'; script-src 'self'; style-src 'self'; img-src
  'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors
  'none'`. So: no inline `<style>`, no inline script, no `style` attribute written as HTML (React sets styles
  through the CSSOM, which the CSP allows). Anything added later, including group 5, keeps to it.
- The access token, the CSRF value, new API tokens (after their dialog is closed) and connection URLs are never written to the DOM, the URL or `localStorage`.

## The swap in group 5

Screens import only from `src/ui/` (`Screen`, `Button`, `TextInput`, `TextArea`, `SelectInput`, `Checkbox`,
`Notice`, `Badge`, `Skeleton`, `Table`, `Dialog`, `ConfirmDelete`) and never style anything themselves. The
design-system components replace `src/ui/*` in a later change (part 2 of `swap-frontend-to-design-system`); the screens and the
tests that find things by role and name do not change.

## Tests

`pnpm --filter @paneloom/frontend test` runs in jsdom with an injected `fetch` (`App({ fetch, storage, now })`),
no server or network. `test/helpers.tsx` has the fake API; it fails any request outside `/api/v1/`.
