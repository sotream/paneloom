## Context

`POST /api/v1/tokens` takes `{ name, role, expiresInDays? }`; `expiresInDays` is an integer from 1 to 365, absent means `expires_at = NULL`. The form (`Access.tsx`) keeps `days` as a string, `""` meaning Never, and sends the field only when it is not empty. The list prints "Created …. Last used …. Expires <date and time>." and "Role: <role>". The created dialog says "Token created" and "Copy the token for <name> now. It is shown only once."

## Decisions

1. **Only the form's default changes; the API default stays "never".** The owner said "Tokens default to 90 days (choices 30, 90, 365, Never)": a list of choices is a form. Changing the server default would silently make every existing script that creates tokens without `expiresInDays` produce tokens that stop working after 90 days, with no change on its side and no warning: a break found three months later, in production. The security gain is already there for people (the form), which is where tokens are created in practice. The API keeps one rule: no field, no expiry. This is recommended; "To confirm" 1 asks the owner.
2. **No `expiresInDays: null` now.** It is needed only to say "never" explicitly once the server default is not "never". Adding an unused value to the contract is speculative, and today `null` is `400` (not an integer). If the owner picks the server default of 90, that change adds `null` (the only way to say "never") and documents it in one go.
3. **Order and labels.** The select is ordered by lifetime: In 30 days, In 90 days, In a year, Never; the labels keep today’s words (365 is "In a year", the API maximum). The form starts on 90 and returns to 90 after a token is created, so the next token is not "never" by accident.
4. **The dialog says what the person chose, not a recomputed date.** The line is built from `expiresAt` of the response: days = `ceil((expiresAt - now) / 1 day)`, so a token created with 90 reads "expires in 90 days" (the request and the answer are the same second). "1 day" is singular. A token with `expiresAt: null` reads "never expires". The role is printed as the API gives it (`editor`, lowercase), as in the designer's frame.
5. **The list uses the same words plus the date.** "Role: editor · expires in 12 days" on one line, with "Expires Feb 15, 2027" (date only, `en-US`, as the rest of the app) so the exact day is readable; a token that expires today reads "expires today" (under one day left). A token past `expiresAt` reads "Role: editor · Expired Feb 1, 2027" with the word, not a colour only; a revoked token keeps showing "Revoked <date>" and not "Expired" (revoking is the stronger fact). "Never" reads "never expires". Created and last used stay as they are.
6. **Security note.** `docs/security.md` gains one sentence: the form defaults to 90 days so credentials are rotated; choose Never only for a token that cannot be rotated. Nothing about the model of access changes.

## Risks

- A person who leaves the default for a long-running service gets a token that stops at day 90 and the service sees `401`. The dialog states the expiry at creation and the list shows it, which is the mitigation; an expiry warning is out of scope.
- The dialog component (`dialog-notice`) may land before or after this change; the content does not depend on it. If it lands first, the token type is used; if not, today's `Dialog` carries the same text, and a later change swaps the shell.

## To confirm with the owner

1. **API default.** Recommended: UI-only (the API without `expiresInDays` stays "never expires"). Alternative: the API also defaults to 90 days, with `expiresInDays: null` meaning never; this breaks scripts that rely on the old default. Which one?
2. **"Never" wording in the dialog.** The designer drew only "expires in 90 days". For Never this change uses "Role: editor · never expires". Is that acceptable to her, and does the dialog need a hint for Never such as "Anyone with this token keeps access until you revoke it"? (not added)
3. **Label of 365.** Kept as "In a year" (365 days, the maximum); the owner wrote "365". Use "In 365 days" instead?
4. **Dialog without Close.** The designer’s token Dialog has no Close x and Esc/scrim do not close it (only Done). This belongs to `dialog-notice`; until it lands, today's Dialog keeps its close behaviour.
