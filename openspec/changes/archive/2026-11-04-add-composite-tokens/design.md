## Context

The converter turns each leaf with a string or number `$value` into one line `--a-b: value;`. Aliases become `var()`; dark files override by CSS name. The designer's samples add leaves whose `$value` is an object (typography), an object or an array of objects (shadow), and an `$extensions` block on some tokens.

## Decisions

1. **A leaf renders to a list of entries.** `render(leaf)` returns `{ name, value }[]`: one entry for a simple token, five or six for typography, one for shadow. The dark comparison already compares by value; it now compares entry by entry, so a dark file can change one property of a typography token or one shadow.
2. **Type decides the shape.** `$type` on the token is `typography` or `shadow` when the value is an object or array; any other object value is an error naming the token and the type. A group-level `$type` is not inherited: the designer's samples put it on every token, and an explicit rule is easier to check.
3. **Typography fields.** Required: `fontFamily`, `fontSize`, `fontWeight`, `lineHeight`. Optional: `letterSpacing`. Any other key is an error. `fontFamily` is a string or an array of strings. A family is written unquoted when it is a plain identifier (`Geist`, `sans-serif`) and double-quoted otherwise, with `"` and `\` escaped. `fontVariantNumeric` comes from `$extensions.<any namespace>.fontVariantNumeric` and must be words of lowercase letters and dashes; two namespaces that disagree are an error. No namespace name appears in the code.
4. **Shadow fields.** Required: `color`, `offsetX`, `offsetY`, `blur`. Optional: `spread` (default `0px`) and `inset` (boolean). CSS order is `[inset ]offsetX offsetY blur spread color`. An array is joined with `, ` in the given order and must not be empty. A layer may be an alias string for the whole value only through the token itself (`$value: "{effect.other}"` with type `shadow`).
5. **Alias targets by kind.** Every token has a kind: simple, typography or shadow. An alias inside a composite field must point at a simple token. A token whose whole `$value` is an alias and whose type is `typography` is an error (it would need one reference per property); a whole-value alias with type `shadow` must point at a shadow token. Simple tokens alias simple tokens as today.
6. **Value hygiene for composites.** Every emitted string in a composite or extension must not contain `;`, `{`, `}`, a newline or `/*`, so an export cannot close a declaration or a block. Simple tokens are unchanged.
7. **Code syntax check.** For a token with `$extensions["com.figma.codeSyntax"].WEB`, the string must be exactly `var(--<dotted path joined with dashes>)`. This is the only extension namespace the code names, because it is Figma's own. Composite tokens without it are not checked. A mismatch error reads `<token>: code syntax says <web> but the CSS name is --<name>`.
8. **Duplicate CSS names.** Names are collected over all entries of the base theme; a second token that yields the same name is an error naming both token paths. Dark entries must correspond to names that exist in the base, as dark tokens must exist as paths today.
9. **Ordering.** Properties of a typography token are written in the fixed order family, size, weight, line height, letter spacing, numeric variant, so the output is stable.

## Risks

- The real export may differ from the samples (a rounding of line height, an extra key, a font family with a fallback list). The strict checks fail loudly with the token name, and the fix is a small change; a quiet pass would hide a mismatch between Figma and code.
- Failing on a code syntax difference could block a harmless export, for example a fallback written as `var(--x, #fff)`. If that happens the check is relaxed in its own change.
