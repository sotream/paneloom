## Context

This design was written on `main` (bc1ca870) against the designer's Figma file `PTD-Components` of 19 November. The file was read only. No screenshot of the file is committed. Nodes read, with their descriptions:

- `EmptyState` set `415:5175`, with the variants `page=dashboards-no-data` `503:12601`, `page=dashboards-viewer` `503:12610` and `page=sources-no-access` `503:12619`.
- `WidgetShell` set `139:68`, with the variants `state=ready, highlighted=true` `503:12630` and `state=ready, peek=true` `503:12651`.
- `AppNav` set `415:4455`.
- `ChatPanel` set `420:5705`, with the variant `state=conversation` `419:5059`.
- `DashboardCard` `414:4350` and `VersionRow` `451:8336`, for relative time.
- The "App shell — screens" frame `415:4478` was listed. Its "Dashboard · ⋯ menu" frames (`503:12673`, `503:12761`) belong to `alerts-ui` and are not used here.

## What Figma says and what the code does

| Item | Figma | Code today | This change |
| --- | --- | --- | --- |
| `dashboards-no-data` | tile `database`; "No data yet" / "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here."; no button | the same texts, tile `layout-grid` (`screens/Dashboards.tsx:143`) | tile `database` |
| `dashboards-viewer` | tile `layout-grid`; "No dashboards yet" / "Dashboards your team creates will appear here."; no button | the same (`Dashboards.tsx:136`) | none |
| `sources-no-access` | tile `database`; "No sources yet" / "Ask an admin to connect a database or upload a CSV file."; no button; no P mark | the same texts, the animated P above the state, no tile (`screens/Sources.tsx:188-207`) | tile `database`, no animated P |
| `highlighted` | `accent-wash` over everything under the 56 px header; "appears at base, holds 1200 ms, fades at slow"; separate from selected | `WidgetShell` `highlight: "in" \| "out"` (`WidgetShell.tsx:72,183`), `.pl-shell__wash` inside the body (`styles/motion.css:48-63`), hold `HIGHLIGHT_HOLD_MS = 1200` (`canvas/motion.ts:4`) | none. A hovered row stops holding it (next row) |
| `peek` | "while the pointer is on a chat line about this widget: 2 px border-strong inside". Ladder: default 1 px `border-default` → hover 1 px `border-strong` → peek 2 px `border-strong` → selected 2 px `text-default` | not built ("peek … (not built yet)", `docs/design-system.md:50`). A hovered summary row bumps and holds the wash (`canvas/index.tsx:101-104,241`; `useHighlight(…, held)`, `motion.ts:56-90`) | new `peek` prop. The row drives `peek`, not the wash |
| Account | `Account` 28 high, `space-1` padding and gap, 24 px avatar on `surface-sunken`, initial `control` / `text-muted`, chevron 16 | `.pl-account` height `--size-control-s` (28 px, `catalog/tokens/export/dimension.json`), `--pl-avatar` 24 px (`styles/app-nav.css:23-27`) | spec text and a layout check only |
| "Added" | `label` / `text-muted` (`419:5086`) | `.pl-summary__action` `text-muted` for every action word (`styles/chat.css:46`) | spec text only |
| Relative time | "Updated 2 h ago" (`DashboardCard`); `VersionRow` "You · 14:02", "AI · 13:58" in day groups | `relativeTime` (`messages.ts:202-217`), callers `Dashboards.tsx:105`, `dashboard-header.tsx:126,231`, `Sources.tsx:157`, `canvas/history.tsx:172`. Old words remain in DS examples: `DashboardCard.tsx:23` ("1 h ago", "now"), `shell-components.test.tsx:181-183,202` ("Updated now"), `DashboardCard.stories.tsx:45` (`updated: "now"`) | the examples use the rule's words. The rule names the alert check time |

## Decisions

1. **No `page` prop on `EmptyState`.** Figma models the pages as one component with a `page` property. The code's `EmptyState` is one shape with `icon`, `heading`, the line and `actions`, and the screens choose the text. A `page` prop would move the frontend's texts into the design system for six pages that each already work. The stories carry the Figma names (`Dashboards no data`, `Dashboards viewer`, `Sources no access`). This differs from how `alerts-ui` words "`EmptyState` SHALL get `page=alerts`"; the designer is asked (WAITING 5).
2. **`peek` is a boolean prop and a class, `pl-shell--peek`.** The second pixel is an inset `box-shadow` over the 1 px border, as `selected` does, so the widget does not change size. Precedence:
   - `selected` wins over `peek`, and `peek` wins over hover.
   - In `low_confidence` the dashed style stays, as for `selected`.
   - `peek` and the wash can show together: the border and the body are separate layers.
3. **The row's keyboard focus peeks too.** Figma says "pointer". The row is focusable today and reports focus as it reports hover (`Chat.tsx:101`). Keeping both gives a keyboard user the same link from the row to the widget. Its own `accent-wash` background on hover and focus stays (`chat.css:44`). See WAITING 2.
4. **The wash is only for a change.** `useHighlight` loses its `held` parameter, and `DashboardCanvas` stops bumping the wash on `hoverId`. `hoverId` becomes `peek={hoverId === w.id}`.
5. **Sources, not an admin.** As drawn: the `database` tile and no animated P. The animated P stays only for the admin's first run ("Add your data"). See WAITING 6.

## Accessibility

- **Not colour alone.** `peek` adds width as well as colour (1 px to 2 px), so it differs from hover by weight and from selected by tone. It only mirrors a row whose text already names the widget ("Changed Revenue by country"). It is not announced and adds no ARIA. The wash is `aria-hidden`; the chat answer is the text that announces a change.
- **Focus.** Focus does not move to the canvas when a row is hovered or focused. The row keeps its own focus ring (`--pl-ring`). The widget's focus rings (`focus-ring-surface` on its controls) do not change.
- **Motion.**
  - `peek` changes `border-color` and `box-shadow` over `--motion-duration-fast`, `--motion-ease-standard`, like hover. Nothing moves, so reduced motion keeps the same short transition ("Small controls").
  - The wash keeps its rule: `base` in and `slow` out, `fast` both ways under `prefers-reduced-motion: reduce` (`motion.css:62-63`).
- **Empty pages.** The heading is the `h2`, the icon is `aria-hidden`, and a person who cannot act gets no button and no disabled button.
- **Account.** The 28 px target passes WCAG 2.5.8 (24 px minimum), and its accessible name stays "Account menu".

## WAITING (the designer has not decided)

1. **"Changed" colour.** Figma draws "Added" in `text-muted` and "Changed" in `text-subtle` (`419:5107`). The code uses `text-muted` for both. Until she answers, both stay `text-muted`.
2. **Peek on keyboard focus** of a summary row. Decision 3 is our reading.
3. **Peek outside `ready`.** It is drawn for `ready` only. Our reading: it combines with every state and keeps the dashed style in `low_confidence`.
4. **Version history times.** `VersionRow` shows the clock time ("AI · 13:58") in day groups. "Relative time" names "a version". This waits for her `Dialog` `list` and `VersionRow` pull request (`review-fixes-3` 8.1), and the Version history dialog keeps `relativeTime` until then.
5. **`page` prop or composition** for `EmptyState` (decision 1).
6. **No animated P for a non-admin** on the empty Sources page (decision 5).

## Out of scope, noted

- **The admin's "Add your data" body.** Figma's `page=sources` says "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database." The code and the living spec say "Upload a CSV or connect PostgreSQL. …". This is not in this change's list. It is a question in the pull request.
- **A stray link in `AppNav` `section=alerts`.** The variant has a "Dashboards" `NavItem` with its line drawn below the bar. It looks like a stray layer.
- **Dashboard menu.** The new dashboard menu (Copy link, Email report…) belongs to `alerts-ui`.
- **Older examples.** The scenario "The header's rows" of `app-shell` ("Updated now") and the `widget-inspector` History example ("You · now") are older examples that "Relative time" overrides. They are left to their own changes' archive.
