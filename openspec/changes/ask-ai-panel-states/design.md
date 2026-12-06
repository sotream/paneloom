## Context

Part 1 of 3 of [#867](https://github.com/sotream/paneloom/issues/867) (see `proposal.md` for the split). Figma: page "Dashboard & Ask AI", frames "Ask AI · working — screens", "· errors, collapsed, view only" (and the same frames "· Dark"). Her text wins over the frames.

## Decisions

### Designer decisions ([#867](https://github.com/sotream/paneloom/issues/867), items 1 to 10)

**Decision (1): one status line while the AI works.** A pulsing dot (`accent-fill`, 8 px) and "Working on your request"; from 5 s a counter "· 12 s" in `text-subtle`, after a minute "1 min 5 s".
Why: no made-up stages.
Rejected: made-up stages (the step list).

**Decision (2): a second line for a local model.** With provider `ollama`, from about 10 s: "Using a free local model, so answers can take a while." (`caption`, `text-subtle`). Not for API providers.
Why: none stated beyond the line itself (a local model is slow).
Rejected: none stated.

**Decision (3): the send button becomes Stop.** Same plate, `Icon/square` 8 × 8 radius 1.5, `icon-default`; tooltip and `aria-label` "Stop"; on hover and focus the square shrinks to 0.8 and returns.
Why: closing the request already stops the model on the server.
Rejected: none stated.

**Decision (4): the field stays available.** Everything typed is one draft; Enter does nothing while the AI works (Shift+Enter is a new line).
Why: none stated.
Rejected: none stated.

**Decision (5): Undo of the previous change is disabled while the AI works.** Tooltip "Wait for the answer".
Why: none stated.
Rejected: none stated.

**Decision (6): a new send button, replacing the filled button of #548.** Empty field: no plate, the arrow in `border-strong`. Something to send: plate `surface-action-soft`, arrow `icon-default`; on hover and focus `surface-action-soft-hover` and the arrow lifts 2 px and returns. New tokens: `surface-action-soft` Light `#E6DACF` / Dark `#34353A`, `surface-action-soft-hover` Light `#D9CBBE` / Dark `#3F4045` (today in `pending-tokens.css`).
Why: none stated.
Rejected: the filled button of #548 (`surface-inverse`, `surface-inverse-disabled`).

**Decision (7): after Stop.** "Stopped. Nothing changed." (`body`, `text-muted`) and Retry, an IconButton `rotate-ccw` with the tooltip "Retry". The stopped request goes back into the field, cursor at the end, unless something was typed there meanwhile.
Why: none stated.
Rejected: none stated.

**Decision (8): a request that did not reach a result always goes back into the field.** Stop, a failure, a first request whose dashboard was not created. The first request on a new dashboard clears the field on send like any other.
Why: none stated.
Rejected: none stated.

**Decision (9): a failure looks like Stopped.** The person's bubble stays; under it `circle-alert` in `status-error` and the message in `body` / `text-default` (only the icon is red); Retry as in 7. Retry only where trying again can help: an invalid answer, `provider_unreachable`, `provider_timeout`. No Retry for `answer_cut_off`, `widget_not_found`, `remote_not_allowed` (admin: a link to Settings); the message says what to do.
Why: none stated beyond "only where trying again can help".
Rejected: none stated.

**Decision (10): `version_changed` loads the new version first.** Load the new version at once (the canvas shows what changed), put the request back into the field, text "The dashboard changed meanwhile, so your message was not sent. It's back in the field.", and a Button s secondary "Send again".
Why: today "Send again" reloads and sends at once, before the person sees the change.
Rejected: reload and send in one step.

### Engineering decisions

- **Stop is an abort of the fetch.** `sendChat` takes an `AbortSignal`; the panel keeps one `AbortController` per turn. The server already stops on a closed request, so no endpoint is added. Stop is not an `ApiError` and not a failure: `isAbort` already returns early, and the panel sets the stopped turn state itself.
- **The counter is not announced.** The log is a polite live region; a per-second text would be read out. The counter is `aria-hidden`; the words "Working on your request" are announced once.
- **Dot size for the working line, not the steps' 8 px dot.** Same `accent-fill` pulse as the step dot of `ChatSteps` and the same reduced-motion rule; `ChatSteps` stays for settled answers until change 2 removes it.
- **Provider for the local line** is `model.provider` of the settings the page loads (`SettingsView`). The line is a function of that value only.
- **Failure kinds are one function**: a code (or none for an invalid answer) to `{ message, retry, settingsLink }`, so a further code is one row.

## Open questions

1. **Text size of the working line.** She gives the dot, the words and the counter colour, not the type style. Default: `label` (12/16) like the steps it replaces; `body` if she says so.
2. **Stop after the server stored the version.** If the abort arrives after the answer was stored, "Nothing changed" is false and the answer shows on the next load. Default: after Stop the panel reloads the conversation once; a stored answer then appears as an ordinary answer. She has not said.
3. **Retry vs the field.** After Stop or a failure the request is in the field and Retry also sends it. Default: Retry sends the stopped request at once and clears the field if it still holds exactly that text. If she wants Retry to only refill the field, say so.
4. **Send again vs an edited field.** After `version_changed` the request is in the field. Default: "Send again" sends the original request on the new version (the field is cleared if it still holds exactly that text). If the person edited the field first, should it send the field's text?
5. **Failures that are not on her list.** A network error, a server error, a source error on a first request: Default: no Retry (the request is back in the field, so the person can send again). Today these show Retry.
6. **Settings link for a non-admin.** For `remote_not_allowed` the text says "See Settings." Default: the link only for an admin; the same text without a link for others. No new copy was given for an editor.
7. **Square fill and the quote.** The Stop square: filled or outlined? Default: filled `icon-default`. "It's" in the `version_changed` text is written with a straight apostrophe in the issue; the spec copies it (the viewer line elsewhere uses U+2019). Which one?
8. **Conversation still loading.** Today the button is also disabled while the history loads. Default: it looks as for an empty box with the tooltip "Waiting for the answer"; not the Stop button, because nothing can be stopped.
9. **Empty field while the AI works.** Stop shows whether or not the field holds text. Default: yes.
