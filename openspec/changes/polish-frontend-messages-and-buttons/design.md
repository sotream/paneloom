## Decisions

- **Layer rule.** A screen shows at most one `primary` button per layer. The page is a layer, an open dialog is another. When a dialog is open, the page's own `primary` buttons render as `secondary` (the page is inert behind it). Simplest implementation: the page buttons that open a dialog are always `secondary`, and the dialog's submit is `primary`.
- **Sign-in.** With an identity provider, the provider link is the main action; the token form is the fallback. In token mode the form's submit is the only action.
- **Codes.** `E_` plus the upper-cased backend code, for the closed list the backend returns from a widget run. Unknown or missing codes are `E_UNKNOWN`. The code is shown next to the sentence, never raw error text.

## Open questions

- None for the designer: the rule is hers; the choices above only apply it.
