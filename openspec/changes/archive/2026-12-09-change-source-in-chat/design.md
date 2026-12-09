## Context

The designer's decision is in https://github.com/sotream/paneloom/issues/930 (Figma: light 907-20683, dark 907-20945). It replaces "the source changes only on the start screen" of #523 (decision 4 of the archived `dashboard-start-screen`, and the panel-layout sentence of "New dashboard" in `chat-panel`).

Today the source moves only with `PUT /api/v1/dashboards/:id` and a `sourceId` ("A dashboard's source can change until it has had a widget"): it stores a version and deletes the whole chat. The chat route reads the last `historyTurns` messages of the dashboard for the model. The panel has no source control; a dashboard with a conversation shows the source only in the meta line.

## Decisions

Designer's decisions (copied from #930):

**On the start screen**

1. Changing the source clears the field only if it holds an idea the person has not edited. Anything typed or edited stays.

**In the chat**

2. Under the latest answer, after its options: "Source: <name>" (`label`, `text-subtle`) and "Change source" (Button ghost s). It opens the source list of the start screen.
3. Shown while all of these are true: the dashboard has never had a widget, the latest answer is a question or a text, the person can send messages, and there is another source or the person can add one.
4. After another source is chosen, the person stays in the chat:
   - the options of the last answer go;
   - the last request comes back into the field and is not sent, unless it is an unedited idea or a picked option, or the field already has text;
   - the line from 2, the meta line under the title and the ideas on the canvas show the new source.
5. The change leaves no trace in the chat and adds no version.
6. The model gets only the messages sent after the change.
7. If the old source is restricted, the chat is cleared as today and the start screen opens, with the request in the field as in 4.

**Why**

- A long request is not lost, and an idea that no longer fits is not sent by mistake.
- The way out is next to the field, where the person is looking.
- Any answer without a widget gets it, so nothing has to guess whether the source is wrong. The prompt text stays as it is.

**Rejected**

- A popup before sending: only the model can tell that the request doesn't fit, so the person would wait twice.
- A source menu under the dashboard title: too far from the field.
- Going back to the start screen: interrupts the conversation.

This replaces "the source changes only on the start screen" (#523) and, for an open source, the clearing of the chat.

Issue: https://github.com/sotream/paneloom/issues/930

Engineering decisions that make these work (the designer's text does not settle them):

A. **A new route, not `PUT`.** `PUT` stores a version and clears the chat, which decisions 5 and the open-source part of 7 forbid. `POST /api/v1/dashboards/{id}/source` takes `{ baseVersion, sourceId }`, stores no version, and keeps or clears the chat by whether the old source is `restricted`. `baseVersion` is only a stale-page check. The `PUT` move stays for the start screen, which has no conversation.

B. **The cut is a column, not a deletion.** Decision 5 says no trace in the chat, so the messages stay stored and visible in the panel; decision 6 says the model does not get them. `dashboards.chat_from_seq` holds the highest message `seq` at the change; the chat route reads history with `seq > chat_from_seq`. This is a backend change; the prompt, its builder and its ids are untouched, so no eval run and no owner decision on prompt text is needed. The count of questions answered by a question in a row is taken from the same, shorter list.

C. **Access.** The new source must be one the person can read: the picker lists only sources with `use`, and the route needs `use` on the new and on the old source (as the `PUT` move does) and `edit` on the dashboard. A move onto a restricted source restricts the dashboard (existing rule). A restricted old source clears the chat because the readers of a restricted dashboard may not be allowed to read text written against it after it moves to a source they can read.

D. **"Unedited idea or picked option" is page memory.** The panel flags a request at send time when it came from an idea card with no change or from an option button. After a reload it counts as typed and returns to the field. Nothing is stored on the server for this.

E. **Condition 3 reuses `sourceLocked`.** "Never had a widget" is the `sourceLocked: false` of `GET /dashboards/{id}`, so the button is never shown when the server would refuse.

F. **After the restricted clear the page is the start screen** because it has no conversation and no widget ("When the start screen shows"); no new layout is needed.

G. **The change is recorded in Activity.** Owner's decision (7 Dec): when the source changes in the chat, one `access` entry "Changed the source of dashboard <title>" is written in the change's transaction and shown in Activity (`audit-log`, "Changes of access are recorded"). The clearing case keeps its entry "Cleared the chat of dashboard <title> (source changed)". The new route has its row in the permission table (`roles`, `editor`) and in the table of needs (`resource-access`).

H. **The designer confirmed the defaults (her answer on #930, 7 Dec: 1–5 yes).** (1) An unedited idea or a picked option is flagged in page memory at send time; after a reload a request counts as typed. (2) When the field already has text, the last request is not put back and stays only in the chat above. (3) The line and "Change source" are hidden while a turn runs and return when the answer settles. (4) Focus goes to the message field, caret at the end. (5) The dashboard's `updatedAt` is not bumped, so the Dashboards list does not reorder.

## Risks

- A message sent from another window between the choice and the answer lands on the new source with an empty history or on the old source; the next reload shows the truth. The route does not lock the chat.
- The panel may show an answer written for the old source above the line "Source: <new>". That is the designer's intent (no trace).
- `updatedAt` stays unchanged, so the Dashboards list does not reorder after a source change. Default; say if the owner wants it bumped.
