## Context

Issue: [#902 CopyButton: a shorter error, and the link in Share when copying fails](https://github.com/sotream/paneloom/issues/902) (the designer). Figma: PTD-Components, page Actions, node 879-1113 (https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=879-1113). The Figma file was not read for this spec (the connector was not used); her issue text is the authority. Every text and token below is hers. Her answers of 2026-12-07 are folded in: [issue comment](https://github.com/sotream/paneloom/issues/902).

## Decisions

**Decision (designer, #902): a short error everywhere ("Couldn’t copy", `caption` / `status-error`, until the next click), and in Share the link in a read-only field above the footer ("Couldn’t copy. Select the link and copy it by hand.", `label` / `status-error`, the link selected, no text next to the button).** Why: the advice "select the text" only helps where the person can see the text; the long sentence is too long next to a button. Rejected: the long text everywhere; only the short error in Share, which leaves no way to get the link.

**Decision (designer, #902, answers 1 to 3): the apostrophe is curly ("Couldn’t") in both texts, the dashboard menu items "Copy link" and "Copy for AI" say "Couldn’t copy" too, and the field's label "Dashboard link" is visually hidden.** Why: the rest of the app's copy uses "’"; one wording for a failed copy everywhere; the sentence above the field already names it. Rejected: a straight apostrophe; leaving "Could not copy" in the menu; a visible label. See [her answer](https://github.com/sotream/paneloom/issues/902).

Kept as it is (her point 3): the check icon and "Copied" for 2 seconds, the `loadFailed` texts.

## Engineering decisions

1. **Three optional props on `CopyButton`, not a render prop.** `quietFailure` (draws no text), `onFailed` (called per failure) and `onCopied` (called per success, so Share removes its block without a flicker on a repeat click) let Share own the message and the field; every other caller is unchanged. Alternative: a `renderFailure` slot; more API for one caller.
2. **`COPY_FAILED` changes value to "Couldn’t copy"** and stays exported; the `loadFailed` fallback in `CopyButton` uses it. The old sentence is deleted, nothing else carries it.
3. **Curly apostrophe** in "Couldn’t" (her answer 1), as in "won’t" elsewhere in the app's copy. The menu items in `copy.ts` take the same text (`copyLabel` returns "Couldn’t copy"); the `copy-for-ai` requirement "Dashboard Copy for AI" names it.
4. **Selecting the link**: the field's text is selected in an effect when the block appears and on every later failure (`select()`), without moving focus, so the button keeps it and the keyboard flow is unchanged. The sentence is the `role="status"` so a screen reader hears it.
5. **The block sits between `DialogBody` and `DialogFooter`**, outside the scrolling body, so a long list of grants does not push it out of view. Dialog height rules of `dialog-notice` stay; the block adds its own height to the box.
6. **Other `CopyButton`s** (token and code values in dialogs, query tab, Activity) get only the short text: the value is visible next to them.
