## Context

Read first: `docs/spec.md`, `chat-panel` ("Message box", "Suggestions come from numeric columns", "Ideas under an answer about the data", "Clarify", "The field while the AI works", "Accessibility of the panel"), `dashboard-start-screen` ("The describe step", "Idea cards", "The IdeaCard component"), `form-components` ("The SelectMenu popup", "Combobox and ComboboxMenu"), `dialog-notice` ("Menu sections and messages"), `icon-catalogue`, `controls` ("Icon gestures, third set").

What the code does today: `suggestPrompts(schema, max = 4)` in `packages/model/src/suggestions.ts` returns at most one idea per type from one main table; `GET /api/v1/sources/:id/suggestions` (`packages/backend/src/api/chat.ts`) returns it; `MessageBox` (`packages/design-system/src/Chat.tsx`) sends on Enter and has a `leading` slot for the source trigger; the placeholder is chosen in `packages/frontend/src/chat/panel.tsx`.

Figma was **not** read for this spec (no file key in the repository and no read of the file in this session). Everything below comes from the issue text of #1194; the panels A–F are named in it only by their roles (D and E are "No ideas match" and "menu closed after Esc"). Details the issue does not state are listed under "Open questions".

## The designer's decision (issue #1194, copied)

Source: https://github.com/sotream/paneloom/issues/1194

### Decision
- "/" at the start of the field or after a space opens an ideas menu above the field, as wide as the field. Not inside a word ("revenue/cost").
- Surface: SelectMenu without the search row; the field is the search. With no text after "/": sections by widget type (Numbers `hash`, Trends `chart-line`, Breakdowns `chart-bar`, Tables `table-2`), first row highlighted. With text: one flat list of matches, first match highlighted. No match: MenuMessage "No ideas match “xyz”. Enter sends it as typed."
- A row is a ready request with the type icon ("Revenue per month"), not a column name. Rows come from the source schema and the catalog, no model call. Same generator as the start-screen idea cards, without their limit of 4: no limit per type, the menu scrolls.
- A pick replaces "/…" with the request text and does not send. Focus stays in the field, caret at the end. Keys: ↑↓ move, Enter or click picks, Esc closes (text stays), Tab closes.
- Send mirrors Enter. While the menu shows rows (nothing typed after "/", or matches), Enter picks, so Send is inactive. With no rows ("No ideas match") or with the menu closed (Esc keeps the text), Enter sends as typed, so Send is active (panels D and E).
- Visible entry: ghost IconButton `lightbulb` at the bottom left of the field (tooltip "Ideas  /"). It types "/" into the field and opens the same menu. Placeholder: "Ask for a change, or type / for ideas"; start screen: "Describe the dashboard you want, or type / for ideas".
- Clarifying question with no options from the model: up to 3 source ideas that fit, as Button s secondary (a pick sends, like ChatOptions), plus a ghost "More ideas" with `lightbulb` that types "/". Model options, when present, win.
- New icon `lightbulb` (Lucide, ISC) in the catalogue, as an `action` icon. It is already in Figma (Foundations, Icons).
- Gesture for `lightbulb` (#543: every icon inside a control reacts): the glass of the bulb redraws from the base upwards, the two short base strokes stay still. Once, `motion-duration-gesture`, same rules as every gesture (`@media (hover: hover)`, nothing when disabled or under reduced motion). It plays on both the Ideas IconButton and the "More ideas" Button. The motion table in `docs/design-system.md` and the Motion / Icon gestures story get the new row.
- In the chat summary rows `layout-grid` stays as it is: there it means "widgets".

### Why
- People see what they can build from their source without leaving the field, and a click on the icon teaches the shortcut.
- `lightbulb`, not `layout-grid`: `layout-grid` already means "widgets" in the chat row ("6 widgets"). Not `sparkles`: it reads as a general AI mark, and here the AI only picks components.
- No limit per type: the main path is typing after "/"; the limit of 4 stays for the start-screen cards.
- Send follows the one rule Enter already follows, so the composer needs no extra state, and a request like "/rev" never reaches the model by accident.
- The gesture "the bulb lights up" says "an idea" at once and uses the same language as `hash` and `chart-bar` (the icon draws itself).

### Rejected
- A backslash or a custom symbol (unusual; "/" is the convention in Slack, Notion, Claude).
- "/" with no visible entry (a newcomer never finds it).
- Chips always shown above the field (noise, takes height in the 340 panel).
- A changing placeholder (disappears on typing, poor for accessibility).
- Preselecting an idea (decides for the person).
- A separate search row inside the menu (two inputs).
- Send always active when the field has text: a click would send "/rev" while Enter picks the first match, so the two inputs would do different things.
- Disabling Send for any "/": an extra case, and it traps the person after "No ideas match".
- A halo with rays, a scale pulse or an opacity flicker for the `lightbulb` gesture: the halo adds elements that a 16 px icon does not have, the pulse is the `layout-grid` gesture and says nothing about an idea, the flicker reads as a glitch.

### Designer's note to the engineer

**Engineer**
Roles, focus handling and the exact keyboard model of the menu are yours; the above is the behaviour I need. Questions in this issue, please, not in Telegram.

## Engineering decisions

1. **Trigger.** The menu belongs to the token that starts at a "/" at the start of the text or after whitespace and runs to the caret or the first whitespace. A query holds no whitespace, so a space ends it and Enter then sends. Why: "/rev" and "Enter sends it as typed" are the designer's text; letting the query hold spaces would make a sentence that starts with "/" never sendable. Pasted slashes do not open it (a pasted URL or path must not pop a menu). After Escape or Tab the menu stays closed for that token so that closing is not undone by the next key.
2. **What a pick does.** As the designer wrote: replaces "/…" with the request, does not send, focus stays, caret at the end of the inserted text. Text after the token stays; the caret goes right after the inserted text. A field that holds exactly a picked request counts as an unedited idea for the source-change and "put the last request back" rules, as if it came from an idea card, since both are the same "idea in the field".
3. **Keys.** ArrowUp and ArrowDown wrap. Enter picks only while rows show; with a message or a closed menu it is the old Enter. Escape stops at the menu (it does not collapse the panel). Tab closes and moves on. IME composition never picks. The menu does not take focus; rows are not tab stops.
4. **ARIA.** The field is a `textarea`, and ARIA in HTML allows only `textbox` on it, so it keeps its role and gets `aria-autocomplete`, `aria-controls`, `aria-haspopup="listbox"` and `aria-activedescendant` only while rows show. `aria-expanded` is not allowed on a `textbox`, so it is not used. If the black-box tester shows a screen reader that does not announce the active row, the fallback is `role="combobox"` on the field, after axe is checked.
5. **Matching.** Case-insensitive, accent-insensitive, a word start of the request ("rev" finds "Revenue per month", "month" finds it too, "evenue" does not). Simple, predictable for a short list, and a typed word is a prefix by habit. No fuzzy search, no ranking: the order is the order of the sections, then the generator's order, so the list does not shuffle while typing.
6. **Ordering and limit.** Sections Numbers, Trends, Breakdowns, Tables; within a section the main table first (so the four card ideas are the first of each type), then the other tables in schema order, columns in schema order. No limit per type and none in total (designer); the list scrolls.
7. **Generator.** One generator: `suggestPrompts` gets an option `all`. With it the cap of four and the single main table go away: every measure gives a `KpiCard`, every measure with the first time column a `LineChart`, every measure × every category a `BarChart`, one `DataTable` per table. The default call is unchanged, so the cards and `GET /suggestions` do not change. The API gets `?all=true`. No model call, no billed call, no write: the request reads the schema as the cards' request does.
8. **Height.** The list is at most 256 px (8 rows, the `SelectMenu` list height) and at most the room on its side less `space-4`; it opens above the field and flips below only when above has less than 3 rows of room and below has more.
9. **Empty cases.** With no idea at all, or while the request runs or after it fails, the menu shows a message and the field behaves as if there is no match: Enter sends as typed.
10. **Send.** `sendDisabledReason` gains one state, "an ideas menu with rows is open" → "Pick an idea". A click on the inactive send button changes nothing, so a click cannot send "/rev" while Enter picks (the designer's reason).
11. **Reduced motion.** Menu: fade only, no transform. `lightbulb` gesture: none.
12. **Light and dark, narrow.** Tokens only; the menu is as wide as the field in the 340 px panel and in the sheet; one line per row with ellipsis; it shrinks with the visible viewport when the on-screen keyboard is up.
13. **Clarifying question.** The fallback buttons are the first three ideas of the source's default suggestions, minus the ones a widget already carries ("Ideas under an answer about the data"), as the designer said "up to 3 source ideas that fit"; "fit" is read as "the source's own ideas that are not on the dashboard yet", because choosing by the question would need a model call.

## Open questions

Where the issue is silent (the Figma panels A–F may answer some):

1. **Where "Ideas" sits next to the source trigger** on the start screen (before or after it, spacing). Chosen: the source trigger keeps the left edge, "Ideas" follows it.
2. **Query with spaces.** Chosen: the query ends at the first space (decision 1). Alternative: allow spaces so "/total am" can match, and let Enter pick until no match.
3. **Matching.** Chosen: word start. Alternative: any substring ("mount" finds "Amount").
4. **Order of matches.** Chosen: section order, then generator order. Alternative: best match first.
5. **Several tables.** With many tables the same idea text can repeat ("Total amount" in `orders` and `refunds`); the second is dropped. Alternative: name the table in the text ("Total amount, refunds"). Also: a cap on the total (a source with 200 columns gives several hundred rows). Chosen: no cap.
6. **Empty and loading texts.** "No ideas for this source. Enter sends it as typed." and "Loading ideas…" are mine.
7. **Tooltip of the inactive Send** while rows show: "Pick an idea" is mine.
8. **Scoped message and open question.** The menu works there too, but their placeholders ("Describe a change to this widget", "Or type your answer") do not mention it. Alternative: add ", or type / for ideas".
9. **Touch size.** Rows are `size-control-m` (32 px); on a touch device the rows may need 40–44 px.
10. **Tooltip "Ideas  /".** Rendered as the name and a key hint; the exact tooltip style for a shortcut is not defined elsewhere.
11. **The cut at the field limit** (a pick near 2000 characters) is mine.
12. **Announcing the count.** "N ideas" is not announced when the menu opens; only the active row and the messages are.

## Notes at archive (21 Dec 2026)

- First idea of each type: with two measures, the `all` list now starts Breakdowns with the measure the start-screen card uses ("Quantity by status"), so the rule "the four card ideas are the first of each type" holds; the "More than four" scenario was corrected to match.
- Safety cap (owner, 21 Dec): the `all` list stops at 500 ideas. Ordinary sources stay below it. If the designer picks a smaller cap with a "type to narrow" hint (question 5 on #1194), that is a delta.
- The scrolling list carries `tabindex="0"` for the accessibility check of scrollable regions; rows are never tab stops and Tab closes the menu first.
- A failed read shows the failure message for that open; the next open reads again.
- Enter while the ideas are still loading sends the text as typed, as the spec says for "no rows".
