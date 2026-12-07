## Context

Issue #913 (https://github.com/sotream/paneloom/issues/913) by the designer. The start screen already shows the source's suggestions as `IdeaCard`s (`dashboard-start-screen`, from `GET /sources/{id}/suggestions`, `suggestPrompts`); a clarifying question's options are `ChatOptions` under the latest answer (`chat/panel.tsx`). The header's meta row is in `app-navigation` "Dashboard page header".

## Decisions

### Her decisions (issue #913, "Decision / Why / Rejected")

- **Decision:** ideas under the answer. **Why:** people ask about the data in order to build something from it. **Rejected:** the answer alone; ideas under every answer, which would be noise. Source: #913.
- **Decision:** the source's name is the link. **Why:** the columns are one click away, without asking the AI. **Rejected:** a separate button in the header. Source: #913.

### Other items of the issue taken as specified (no Decision block; Rejected: none stated)

- Up to three ideas as `ChatOptions`; a click sends the idea; they can come from `GET /sources/:id/suggestions`; leave out what the dashboard already shows; none left, no buttons; only under the latest answer, only for an editor, gone once a message is sent; the underline on hover and focus; plain text where the page cannot be opened (items 1 to 4).

### Engineering decisions

- **Which answer is "about the data" is decided in the frontend from the person's message,** with a closed list of phrases, not by the model. A model-set flag would need a new field in the answer and a prompt change, which means a billed Haiku and Sonnet run and the owner's OK; the prompts stay as they are. Rejected: any text answer (ideas under every answer, which she rejects).
- **The ideas are derived, not stored:** the latest message, its outcome and the message before it decide, so they are the same after a reload and vanish when a message is sent. The suggestions are read when the answer is shown (the same call and cache as the start screen).
- **"What the dashboard already shows"** means a suggestion whose text equals a widget title, ignoring case and spaces. The suggestions are generated phrases ("Total mrr"), and a widget the AI built may be titled differently; the match is then missed, and the idea shows. Cheap and predictable; see the open question.
- **The link target is `#/sources/<id>`** (View data). Whether the person can open it is read from the list the app already has (`GET /sources` lists only sources the caller has `use` on or that are open, `sources-api`), so no new request.
- **The click sends the idea as a message** through the same function as a clarifying option (`send(text, version)`), so scope, version checks and the audit entry are the usual ones.

## Owner and designer answers (7 Dec)

- Owner: "an answer about the data" is detected in the frontend from a closed phrase list matched on the person's request words, with no model.
- Designer (#913): the link's accessible name is the source's name, the same as the visible text. Add the phrases "what can I ask", "what can I build" and "what can you show"; English only is fine for now.

## Open questions

- Matching "what the dashboard already shows" by title: should it also drop an idea whose widget has the same type and the same measure, which needs a look into the widget's query?
