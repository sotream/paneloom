## Context

Issue: https://github.com/sotream/paneloom/issues/1029 (the designer's issue is the approved decision). Its text, verbatim:

What happened

A Select without `searchable` opens the browser's native menu. On macOS it is light and blurred with a blue highlight, also in the dark theme, and it is positioned by the system. Seen in Settings → Activity (the "All events" filter, 14 rows) and in the Connect PostgreSQL dialog (SSL mode, 4 options). Searchable Selects (dashboards, time zone, source) already use the custom SelectMenu, so the two kinds of Select look and behave differently.

What you expected
Every Select uses the custom menu. In Figma (PTD-Components, Forms) it is SelectMenu, variant content=plain.
- the same surface as SelectMenu (surface-popover, border-strong, radius-widget, shadow-popover), without the search row and its divider;
- rows of 32 px, the selected value with the check on the right, the hovered row on surface-hover;
- width = the trigger, at least 280 px;
- height = what fits in the window: no 8-row cap (that cap exists to make room for the search field); if the list does not fit, the menu opens upward or shrinks and scrolls, with the same ScrollArea cue as in the table and SQL issues;
- keyboard and screen reader behaviour as the native select: arrows, typeahead, Enter, Escape, selected value announced.
Please check the whole app for other native selects. Light and dark.

Why: the native menu cannot follow the theme or the design system, and the same control should not change its look depending on whether it has a search field. It also shows in dark theme as a light popup.

Rejected

Keeping the native menu for short lists (the rule "searchable means custom" made the look depend on a prop, which is what people noticed).
Adding a search field to every Select (a search row on four options is noise).
Keeping the 8-row cap for the plain list (the Activity filter would need scrolling for 14 short items that the native menu shows at once).

## Decisions taken in the spec

- Replaces: "The native select" (form-components), the native `<select>` of `SelectInput`, and the earlier `search={false}` of `SearchableSelect` that kept a hidden filtering field.
- Native selects found in the app: `SelectInput` / `NativeSelect` of `src/ui` (alert form measure, operator and every `SelectInput` without `searchable`: SSL mode, day of month, the number selects), the Activity "Event" filter, and the inspector's sort setting (`settings.tsx`). All moved.
- The menu's existing popup logic (`useTopLayer`: above when there is more room, otherwise a max-height) already gives "opens upward or shrinks"; the plain list is a `ScrollArea` with `scrollbar-gutter: auto`, since a menu should not reserve a track.
- The hidden text field stays for the keys and the screen reader (focus stays in it, `aria-activedescendant`); typing in the plain menu never filters: it is typeahead.
