## Context

Read on `main` (abb6f1f) against Figma `PTD-Components`, nodes 253:1829 and 50:3.

- `MenuItem` already has `icon`: before the label in `icon-default`, and in the `danger` tone after the label (`dialog-notice`, "A danger menu item has its icon on the right"). Rename, Copy link and every Delete item use it.
- Figma's `showIcon` is a leading icon in `icon-muted`. In its `danger` variant Figma shows the trailing `trash-2` and, with `showIcon`, a leading icon too.
- `Button` has a leading `icon` and no trailing one. `Menu trigger="text"` draws its own chevron; `trigger="button"` has no chevron.

## Decisions

1. **A new prop `leadingIcon` on `MenuItem`, `icon` untouched.** Reusing `icon` would move the colour of Rename and Copy link from `icon-default` to `icon-muted` and, in the danger tone, move the trash icon to the left. The brief says existing menus must look unchanged, so the Figma `showIcon + icon` pair becomes the one prop `leadingIcon` (absent = off). **Open question for the owner and the designer:** should `icon` later be folded into it (the Figma file has no icon-default leading variant)? Not decided here.
2. **Leading icon in the danger tone** is `status-error` and sits before the label; the existing right-hand `icon` stays. Both may be present, as in Figma.
3. **`trailingIcon` on `Button`**, a `ReactNode` like `icon`, 16 px, no default (the caller passes `ChevronDownIcon`). Its colour is inherited from the same rule as the leading icon, per variant and state, so it needs no colour of its own. The icon is `aria-hidden` (decorative).
4. **No change to `Menu`.** `trigger="button"` still draws no chevron. Whether the Add source trigger shows plus and chevron-down is the owner's screen work, done by passing a `Button` or by a later `Menu` change.
5. **`mysql` entry** `{ icon: DatabaseIcon, label: "MySQL" }`; the Add source menu item reads "MySQL or MariaDB", the tile label stays "MySQL" as the brief says.

## Risks

- Decision 1 adds a second icon prop on one component; documented in `docs/design-system.md` so the two are not confused.
