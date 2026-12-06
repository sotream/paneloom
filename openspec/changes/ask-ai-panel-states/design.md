## Context

Part 1 of 3 of [#867](https://github.com/sotream/paneloom/issues/867) (see `proposal.md` for the split). Figma: page "Dashboard & Ask AI", frames "Ask AI · working — screens", "· errors, collapsed, view only" (and the same frames "· Dark"). Her text wins over the frames.

## Decisions

### Designer decisions ([#867](https://github.com/sotream/paneloom/issues/867), items 1 to 10)

**Decision (1): one status line while the AI works.** The working dots (three dots, see the answer to 18 below) and "Working on your request" in `label` (12/16), `text-muted`; from 5 s a counter "· 12 s" in `text-subtle`, after a minute "1 min 5 s".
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

**Decision (10): `version_changed` loads the new version first.** Load the new version at once (the canvas shows what changed), put the request back into the field, text "The dashboard changed meanwhile, so your message was not sent. It’s back in the field.", and a Button s secondary "Send again".
Why: today "Send again" reloads and sends at once, before the person sees the change.
Rejected: reload and send in one step.

### The designer's answers on #867 (6 Dec, 18:09)

Defaults confirmed as settled: 2 (after Stop, when the server already stored the version, the panel reloads the conversation once and shows the stored change as an ordinary answer), 5 (for `remote_not_allowed` a non-admin sees the text with no link: "Ask an admin to allow remote models"), 6 (a typographic apostrophe in "It’s back in the field."), 7 (the Stop square is filled `icon-default`). Items 8, 9, 11 to 14, 16, 17 and 19 belong to changes 2 and 3.

**Decision (answer 1): the size of "Working on your request".** `label` (12/16), `text-muted`, as in Figma; the counter "· 12 s" in `text-subtle`.
Why: it is a status line, not part of the conversation; at `body` it competes with the bubble above it.
Rejected: `body`.

**Decision (answer 3): Retry and "Send again" when the field was edited.** Retry and "Send again" send the original request, the one in the bubble. The edited text in the field goes with the send arrow.
Why: two controls, two meanings: Retry repeats what the person sees in the bubble; the field is where they correct it. Taking the field's text would send something the bubble does not show.
Rejected: taking the text from the field.

**Decision (answer 4): errors not in the first list.** Retry also for a network failure, a 5xx and `source_unreachable`: they pass. No Retry for the other source errors (a hidden column, a rejected or too expensive query): the message says what to change.
Why: the rule is "Retry where trying again can help"; a dropped connection or a busy server is exactly that.
Rejected: no Retry for any of them.

**Decision (answer 18, the status line part): the working dots.** "Working" is three dots (4 px each, 2 px apart, `accent-fill`), as in a messenger's typing indicator: they fade in turn while the AI works; under reduced motion all three stay still. The same three dots replace the single pulsing dot in the status line "Working on your request", so "working" looks the same in the panel and on the rail, and one dot always means "unread" (the rest is in `ask-ai-panel-scope`).
Why: with the pulse as the only difference the working and unread dots are the same dot in a screenshot, under reduced motion and at a glance. Three dots are read as "in progress" without explanation.
Rejected: only the pulse; a ring for "working" (reads as a state of the button, not as activity).

Source: [#867](https://github.com/sotream/paneloom/issues/867), her comment of 6 Dec 2026.

### Engineering decisions

- **Stop is an abort of the fetch.** `sendChat` takes an `AbortSignal`; the panel keeps one `AbortController` per turn. The server already stops on a closed request, so no endpoint is added. Stop is not an `ApiError` and not a failure: `isAbort` already returns early, and the panel sets the stopped turn state itself.
- **The counter is not announced.** The log is a polite live region; a per-second text would be read out. The counter is `aria-hidden`; the words "Working on your request" are announced once.
- **The working dots are one small component** (three 4 px dots, `accent-fill`, a fade in turn, still under reduced motion), used by the status line here and by the collapsed panel's button in `ask-ai-panel-scope`; whichever change is built first adds it. The steps' dot of `ChatSteps` stays for settled answers until change 2 removes it.
- **Provider for the local line** is `model.provider` of the settings the page loads (`SettingsView`). The line is a function of that value only.
- **Failure kinds are one function**: a code (or none for an invalid answer) to `{ message, retry, settingsLink }`, so a further code is one row.

## Open questions

Not asked in #867; the defaults stand until she says otherwise.

1. **Conversation still loading.** Today the button is also disabled while the history loads. Default: it looks as for an empty box with the tooltip "Waiting for the answer"; not the Stop button, because nothing can be stopped.
2. **Empty field while the AI works.** Stop shows whether or not the field holds text. Default: yes.
