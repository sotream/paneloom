## Decisions

- **Heading, same look.** The title element becomes `h2` (or `h3` and `h4` through `titleLevel`) with the classes it has now, so the typography is unchanged. A page that has a main heading above its widgets uses level 2.
- **Names.** `showQueryLabel` and `editLabel` set `aria-label` on the two buttons. Without them the names stay "Show query" and "Edit". The Tooltip of an icon button shows the same text as the name, so it follows.
- **Disabled, not absent.** `hasQuery` still decides whether Show query exists. `queryDisabled` (only meaningful with `hasQuery`) renders it with the native `disabled` attribute, which the Button already styles. This lets an app show the button before a result exists, as the frontend does.
- **Alert.** The error state's message block gets `role="alert"` so a screen reader announces a failure when it appears. Only the error state has it.

## Open questions

- None for the designer: no visual change. If she later wants a different disabled look for Show query, it changes in the Button's disabled style.
