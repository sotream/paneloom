## Decisions

- **Two pull requests, in order.** Part 1 (tokens) first, because Part 2 cannot be built or checked without it. Part 2 starts only after the owner confirms that the designer agreed to keep her export in the private repository.
- **Token source.** The export is stored as the designer delivered it (DTCG files per collection and theme), so an update is a pull request that replaces the folder. The existing `groupTokenFiles` and `tokensToCss` build the CSS; no hand-written token values.
- **Layout tokens.** `packages/catalog/tokens/tokens.json` holds the `layout` tokens the frontend already uses. The export has its own `dimension` collection with layout values. Part 1 decides whether `tokens.json` becomes redundant; until it is shown to be, both are built and a test fails if the same CSS name has two different values.
- **Themes.** As today, the dark theme follows `prefers-color-scheme`.
- **Contrast.** The interim test checks colour pairs the designer did not choose. With her tokens it is replaced by a test over the pairs that the design system uses for text on a surface; failures are reported to her, not fixed in code.
- **Primary buttons.** The designer's rule: inside a widget there is none; `primary` is for the single main action of a screen or popover. Existing screens keep the variants they have; a screen with several `primary` buttons is listed in the pull request for the owner.

## Open questions

- Whether the designer agrees to keep her export in the private repository (asked by the owner).
- Whether `tokens.json` can be dropped after the export is the source.
- Which screens have more than one `primary` button.
