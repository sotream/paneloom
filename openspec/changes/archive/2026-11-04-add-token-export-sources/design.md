## Context

`tokensToCss(base, dark?)` takes two parsed trees. The CLI reads `tokens/tokens.json` and an optional `tokens.dark.json` beside it. The designer's export is several files, with aliases that cross collections.

## Decisions

1. **Merge before convert.** A pure helper `mergeTokenTrees(sources)` takes `{ name, tree }[]` and returns one tree, deep-merging groups. A leaf (an object with `$value`) that appears twice is an error naming the dotted path and both source names. A group and a leaf at the same path is an error too. The conversion code stays as it is; it sees one base tree and one dark tree.
2. **Naming convention decides the theme.** In a directory, `name.json` and `name.light.json` are base, `name.dark.json` is dark. Only those patterns are read; any other `*.json` file in the directory is an error naming the file, so a file called `color.drak.json` fails loudly. Non-JSON files (a README) are ignored. This matches the designer's collections: `color.light`, `color.dark`, `data.light`, `data.dark`, `dimension`.
3. **Cross-file aliases work.** Aliases are resolved after the merge, against the merged base, as before. A dark file may alias a token that lives in a base file of another collection.
4. **Order is deterministic.** Files are read in sorted name order and merged in that order, so the output does not depend on the file system.
5. **Default input is the `tokens` directory.** It contains `tokens.json` (no mode, so base), which keeps the current output. The CLI keeps accepting an explicit file as the first argument and an explicit dark file as the third, as the tests of the previous change use them. A directory as the first argument switches to directory mode and ignores a third argument.
6. **Dashes are the decision.** Segment names stay `[a-z0-9]+(-[a-z0-9]+)*`; `surface-canvas` is one segment, so `{color.surface-canvas}` and `--color-surface-canvas` need no mapping. A slash or an uppercase letter in an exported name is still an error.

## Risks

- Her real export may wrap tokens differently (a root group per file, a `$description` field, or a different alias form). The helper and the checks are strict on purpose; the first real file is a test fixture in its own change, and any adapter is added then.
- Typography and shadow tokens fail the build with a clear message until their change exists. That is intended: a silently dropped token would be worse.
