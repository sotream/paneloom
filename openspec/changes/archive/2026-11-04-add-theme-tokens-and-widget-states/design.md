## Context

`tokensToCss` takes the parsed token tree and writes one `:root` block. Names are dash-joined paths, aliases become `var()` references, an unknown alias is an error. The CLI reads `tokens/tokens.json` (or a path given as the first argument) and writes `dist/tokens.css`.

## Decisions

1. **Light is the base, dark is a delta.** The designer exports one file per mode. The light file is the base. A dark file is optional and may be partial or complete: a token identical to the base is not repeated in the output. A token that exists only in the dark file is an error (a theme may not invent names), so a rename that reaches one file and not the other fails the build.
2. **Output.** `:root { ... }` as today, then `:root[data-theme="dark"] { ... }`, then `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ... } }` with the same lines. A user choice (the attribute) wins over the system setting. With no dark file, or a dark file without differences, only `:root` is written, so existing output does not change.
3. **Aliases resolve against the merged set.** A dark value may be an alias to any token that exists in the base. An alias target is checked once, against the base names, and written as `var(--x-y)`. CSS resolves it per theme at use time, so an alias to a token that the dark theme overrides follows the override.
4. **CLI.** A second argument or, by default, `tokens/tokens.dark.json` next to the base file when it exists. The existing rule stays: a failed run leaves no output.
5. **Same name rules.** The dash-segment check applies to the dark file too. This is the D5 position of the code: Figma may group with slashes, the export maps one to one to dashes; it does not change here.
6. **State vocabulary as data.** `widget-states.ts` exports a frozen record keyed by state name with `meaning` and the shell props that state needs, plus a `WidgetState` type. It is not part of the dashboard description and has no zod schema in the public JSON Schema, so no version bump. A test pins the names so that a renderer cannot add a state silently.

## Risks

- A designer export that uses a different structure for modes (one file with per-mode values) needs a small adapter. The format is deliberately the same DTCG shape per file, which is what a per-mode export gives; if her export differs, the adapter is a separate change.
- The duplicated block (attribute and media query) doubles the dark lines in the CSS. The theme is small, so the cost is a few hundred bytes.
