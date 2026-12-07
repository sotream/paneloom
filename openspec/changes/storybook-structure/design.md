## Context

Issue: [#903 Storybook: the same groups as Figma, foundations, and the AI contract of each widget](https://github.com/sotream/paneloom/issues/903) (the designer). Figma: PTD-Components pages Foundations to Product (https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=0-1). The Figma file was not read for this spec (the connector was not used); her issue text is the authority, including the group table and the order. She says the work can be three pull requests: groups, Foundations, Contract.

## Decisions

**Decision (designer, #903): seven groups, the same in Figma and Storybook, "Introduction" first.** Why: a component is found in the same place in both. Rejected: alphabetical; the parts of a component inside its parent's folder.

**Decision (designer, #903): Contract and Foundations come from the catalog and the token export.** Why: a page written by hand would soon say something else than the product does. For a public repository it also shows the main idea: the AI builds only from these parts, by these rules. Rejected: docs pages written by hand; copying the Figma descriptions.

Her notes, taken as requirements: only the group is added and component names do not change; `Dialog` keeps one story per type, the scrim, the phone and the viewport ones; an explicit meta `id` keeps old story ids and title-comparing checks are updated; Colors in both themes side by side, each value with its token name; Contract has `usage`, the size, the data and what the model may set, with the component in its default state next to it.

## Engineering decisions

1. **"The AI contract of each widget" is generated docs from the catalog.** The source of truth is `catalog[name]` of `@paneloom/catalog` (`usage`, `variants`, `size`, `data`, `props`). The storybook package already depends on the catalog (`.storybook/main.ts` imports it); the Contract story reads the same frozen object the prompt builder reads. No catalog or prompt text changes, and `packages/model` and the eval inputs are untouched, so the "full run after a prompt change" rule does not apply. Rejected: a copy of the text in the stories (drifts).
2. **Props from the zod schema.** `entry.props` is a strict zod object; the allowed values (enum options, `min`/`max`, required keys) are read with `z.toJSONSchema` (zod is a dependency of the catalog; add it to the storybook package only if the import needs it, exact version) or, if the schema shape cannot be rendered, with a small reader of the schema's `shape`. The implementation picks the first that gives every key of the table in `component-catalog` "Component props" and reports in the pull request. A test pins the shown keys to `Object.keys(entry.props.shape)`.
3. **One shared token reader for Foundations.** A module in `packages/storybook` reads `packages/catalog/tokens/export/*.json` (the way `.storybook/main.ts` does, through the catalog's `groupTokenFiles`) and returns names and values per theme; the three pages only draw it. Typography and spacing are read from the `typography`, `dimension` files; motion from `motion.json`; token names are shown as the CSS variable name without `--`.
4. **Ids.** Story ids come from the meta `id` when set, else from the title. Each moved file gets `id` of its old title (`dialog`, `alertspanel`, `emptystate`, ...). The Share and Version history stories split out of `Dialog.stories.tsx` into `Share.stories.tsx` and `VersionHistory.stories.tsx` with `id: "dialog"`, so `dialog--share-restricted` and `dialog--list-many-days` keep working; two files with one meta `id` is legal only if story names do not collide, which holds since the names differ. If Storybook refuses the duplicate `id`, the fallback is a `title`-level `id` per file and a test list update, named in the pull request.
5. **Sorting.** `storySort.order` is written out in full: `["Introduction", "Foundations", [...7 names], "Actions", [...], ...]`, and Contract first through a nested `["Contract"]` entry in each of the five Widgets components. A storybook test compares the built `index.json` order with the table.
6. **The check for a story with no group** is a storybook test over the files' titles and the table (the same way `design-system-docs` already fails on an export without a story).
7. **Icon-only stories** (`AlertBell`, `Chat`, `Filter`, `GrantRow`, `DateFilter`, `Combobox`) are removed unless a test opens them by id; the implementer greps `packages/*/test` and `packages/storybook/test`, keeps those, and lists them in the pull request.
8. **Three pull requests:** (1) groups and moves, (2) Foundations, (3) Contract. Each runs the storybook tests, a11y and layout alone.
9. **The component beside the Contract** uses the existing frame (`Frame`) at the entry's `size.min`.

## Open questions

1. Where does `SearchField` (#878) go if it is not merged first: she says Forms; the table check must not fail before it exists. Specced as "in Forms after `SearchableSelect`" once it exists.
2. Her list has `Illustrations` as a Foundations page and the icon-list stories gone: confirm that the AlertBell/Chat/Filter/GrantRow/DateFilter/Combobox icon stories may all be removed when a tester check uses them (they are kept and listed instead).
3. "Spacing & sizes" is read here as the space, size, radius and layout tokens; say if layout tokens (grid row unit, gutter) belong elsewhere.
4. Should the Contract also name the filter, `targets` and `columns` limits that the validator enforces outside the schema (for example "at most 12 columns")? Specced as the schema's keys only.
