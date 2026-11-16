## 1. Design system

- [x] 1.1 Icons `EyeIcon`, `EyeOffIcon`, `UploadIcon`, `FileTextIcon`, `CircleAlertIcon` (Lucide, `aria-hidden`); a test that `TrashIcon` is `trash-2` and the moon and sun are `moon` and `sun`
- [x] 1.2 `styles/form.css` (imported in `styles.css`): tokens only; the Switch geometry as named properties; reduced-motion variants
- [x] 1.3 `TextField` (`state` default and error, ref, 2 px inset border in focus when in error, no outer ring) and the test of states and of `aria-invalid`
- [x] 1.4 `FormField` (render-prop child, one line, hint or error, `required` and `optional`, ids) and tests: the hint, the error replaces it, never both, no `role` and no `aria-errormessage`, `space-2` gap
- [x] 1.5 `PasswordField` (required `autoComplete`, eye button with swapping name and icon, `noun`, reset on focus out of the group, on submit and on unmount) and tests: masked, reveal, no persistence, the canary is only in the input
- [x] 1.6 `Switch` (native checkbox with `role="switch"`, geometry, colours, label, help, motion) and tests: Space toggles, Enter does not, label click, `disabled`, transitions on the thumb with normal motion and none with reduced motion
- [x] 1.7 `FileDrop` (hidden native input with the label as a Button, states, `onFiles`, `onCancel`, window drop guard, status region, indeterminate bar with the reduced-motion variant) and tests: keyboard, dragover with children, one and two files, announcements, uploading, error look
- [x] 1.8 Contrast tests in `contrast.test.ts` for the pairs of the spec, both themes, and the "no literals" scan of `form.css`
- [x] 1.9 Stories `TextField`, `PasswordField`, `FormField`, `Switch`, `FileDrop` with every state, no secret-like values; the `a11y` job and the layout check green without new allowlist entries; the Storybook test passes
- [x] 1.10 `docs/design-system.md`: the five components, the five icons, the Switch row of the motion table, the focus decision for an error field

## 2. Backend

- [x] 2.1 `reason` and `row` in the `422 csv_invalid` body; OpenAPI and `docs/api.md`
- [x] 2.2 Integration test: 201 columns, `a,b\n1,2,3\n` and an empty body give `csv_too_many_columns`, `csv_malformed` with `row` 2 and `csv_empty`; the body holds no cell

## 3. Frontend

- [x] 3.1 `ui`: `TextInput`, `PasswordInput`, `TextArea`, `SelectInput`, `FileInput`, `Switch` from the design-system parts; `pl-field-native` for the select and textarea; remove the old field markup and rules; `imports.test.ts` and the primary-button test still pass
- [x] 3.2 Validation policy in one small helper (blur for format, submit for empty, first invalid focus, server error on a field) and its unit tests
- [x] 3.3 Connect PostgreSQL: the fields, the messages of the table, `Connect` not disabled by input, the URL as a `PasswordInput`; the secret stays out of the DOM
- [x] 3.4 Upload CSV: `FileInput`, the client checks, the states, Cancel, the error table in `messages.ts` and a test over `dataErrorCodes`
- [x] 3.5 Token form and sign-in: "Token name" and its message, "Create token" not disabled by input; "Access token" as a `PasswordInput` with `noun` "token"
- [x] 3.6 Settings: the two switches (the `PUT` with the saved other values, optimistic with revert, ignore during a save, status and alert), "Columns to hide" in its own form with "Save hidden columns"; update `settings.test.tsx`, `access.test.tsx`, `currency.test.tsx` and the others that name the old controls
- [x] 3.7 `docs/ui.md` and `CHANGELOG.md`

## 4. Closing

- [x] 4.1 `pnpm check`, `pnpm build`, the `a11y` job and the layout check
- [ ] 4.2 By hand: keyboard-only pass through the three forms and the upload zone; VoiceOver and one more screen reader on the error lines, the switch and the status region (the double reading noted in the design); Safari and Firefox for the inset error border and the switch
