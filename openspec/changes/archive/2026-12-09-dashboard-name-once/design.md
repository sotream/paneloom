## Source

Designer issue https://github.com/sotream/paneloom/issues/943.

## Decision / Why / Rejected (the designer's text, verbatim)

### Decision
1. AI names a dashboard once: with its first widget, and only if no one has named it yet.
2. After that, only a person changes the name: with the pencil, with Rename, or by asking in the chat ("Rename this to Sales"). If they ask in the chat, the answer says the new name.
3. A name a person gives before the first widget stays. AI does not replace it.
4. Restore never changes the name. It brings back the widgets and the layout.
5. Undo in the chat keeps the name too, unless it undoes a rename the person asked for in the chat.
6. A duplicate already has a name, so AI does not rename it.

### Why
- People remember a dashboard by its name. If the name changes without them noticing, they can't find the dashboard later.
- Keeping AI's name can mean the person is happy with it.
- People know this from AI chats: the chat gets a name once and keeps it.

### Rejected
- AI updates the name until a person renames the dashboard: a person who likes AI's name has no reason to rename it, and would lose it.
- Restore brings the old name back: a person restores a version to get the widgets back and could lose the name without noticing.

## Designer's answer to question 2 (issue #943, comment)

Questions 1 and 3: yes.

2. **Decision:** yes, but the chat must not say it renamed the dashboard when it didn't. If the name is all the answer would change and the server drops it, show this instead: "To rename the dashboard, tell me the exact name, like “Rename this to Sales”, or use the pencil."
   **Why:** after "Call it something shorter", the answer says "Renamed the dashboard to Sales", but the name stays the same.
   **Rejected:** keeping the AI's text when its name is dropped.

The spec reads it so: when the server drops the title and the answer changes no widget (its widgets equal the stored ones; a `changes` answer always lists at least one), the answer is stored and returned as an `outcome` `message` with that text, and no version is written. When widgets are also in the answer, they are stored and the model's text stays (it describes the widgets).

## What the code does today

- The model may add `"title"` to an unscoped chat answer (`packages/model/src/chat.ts`, `title` in `raw`). A scoped turn (a widget selected) rejects it. The prompt says `Set "title" only for a dashboard built from nothing or when asked.` Nothing checks that, and `chat.ts` in the backend stores `result.dashboard.title` with the new version. So a name the person typed is replaced as soon as the model writes a title, which is the reported bug.
- A draft stores its first dashboard with the typed title, or the placeholder "Untitled dashboard" when none was typed (`Dashboard.tsx`, `UNTITLED`). So "nobody has named it" is already visible in the stored title; no flag is needed.
- Rename by asking in the chat can work today: the prompt allows a title "when asked" and `chat.ts` applies it. It is not reliable: nothing makes the answer say the new name, and the same permission is what lets AI rename unasked.
- Restore and the chat's Undo are the same call (`POST /dashboards/:id/revert`), which writes the old document with the old title. The server cannot tell an Undo from a Restore, so Undo sends `undoTurn: true`.
- Restore-once (#926) already leaves the title out when it compares documents and says "a restore does not change the dashboard's name (issue 943, specced separately)". This change is that spec; the two fit together.

## Earlier decisions this replaces

- Prompt line `Set "title" only for a dashboard built from nothing or when asked.` (`model-prompt`, "The shortened system text"): "built from nothing" no longer means "any turn that builds"; it means the first widget of an unnamed dashboard. The line is replaced by the prompt requirement of this change, after the owner approves.
- `dashboards-api` "Versions and revert": "create a new version whose document equals that of `toVersion`". Now the title of the new version is the current one (restore-once modifies the same requirement, so this change adds a separate requirement and does not copy it).

## How the spec reads the designer's text

- **Enforced in the server, not in the prompt.** The chat route compares the answer's title with the stored one before it writes the version. Three cases keep the new title, everything else drops it and keeps the stored name (no error, no repair, the widgets are stored as the model wrote them):
  1. First widget: the dashboard has no widget, its title is exactly "Untitled dashboard", and the answer adds at least one widget. This is "AI names it once, only if nobody named it".
  2. A rename asked for in the chat: the person's message contains the new title and the answer's `text` contains it too (compared without case and without quotes). "Rename this to Sales" passes with an answer "Renamed the dashboard to Sales". The two conditions together keep an unasked title out: the model's own title would have to appear in the person's message.
  3. Nothing else. A dashboard with widgets, a named empty one, and a duplicate are all the same case: not renamed by AI.
- **The placeholder is the "not named" marker.** A person who types exactly "Untitled dashboard" as a name is treated as not having named it (the pencil on a draft shows that text as its placeholder anyway). Not worth a column.
- **A rename the model can't phrase** ("Call it something shorter") has no title in the person's message, so the title is dropped and the answer's text still says what it did. The person uses the pencil. This is the ceiling of the rule; a stricter or looser test would need reading the message, which the server does not do.
- **Undo.** `undoTurn: true` is honoured only when the current version is an `edit` (a chat turn) and `toVersion` is the version just before it. Then the new version takes the title of `toVersion`, unless that title is "Untitled dashboard": undoing the first turn of a dashboard that AI named does not take the name away (the designer's "unless it undoes a rename the person asked for"). Any other revert, History Restore included, keeps the current title.
- Alternatives left out: a stored `named` flag (a migration for what the title already says); letting the model decide and only checking the text (the bug itself); restoring the name on Undo whenever the title differs (it would take back a name AI set once).

## Prompt change: approved by the owner (8 Dec 2026)

The server rule alone fixes the reported bug and keeps rename-by-asking working when the model says the new name. To make that dependable, the unscoped chat prompt changes by one sentence (see the `model-prompt` delta). Owner decision, 8 Dec: yes to the sentence. Any change of prompt text needs a full Haiku + Sonnet eval run (about 6 USD billed); that run is shared with `widget-rows` (#941): one run after both changes are implemented, done by the orchestrator. The implementer makes the prompt edit and the version tables, coordinated with the prompt edits of `widget-rows`: both touch the same `Changes:` line and grow the system messages, so whichever lands second rebases onto the other's text.

## Risks

- A model answer that renames without the person asking and happens to repeat the person's words is let through. Rare, and visible: the answer's text says the new name.
- An unnamed dashboard that the person later empties keeps AI's name and AI does not name it again (it is named).
