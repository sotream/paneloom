## 1. Frontend

- [ ] 1.1 `Access.tsx` form: options ordered 30, 90, 365, Never; default and reset value "90"; Never sends no field
- [ ] 1.2 Created dialog: the designer's strings, token value with Copy, the role and expiry line (helper: days from `expiresAt`, singular, never), Done only; on `dialog-notice`'s `token` type if it has landed
- [ ] 1.3 List: "Role: <role> · expires in N days" / "expires today" / "never expires", "Expires <date>", "Expired <date>" for a past expiry, revoked wins
- [ ] 1.4 Tests in `test/access.test.tsx` (update "lists tokens, shows a new one once, and revokes", which reads the old dialog text): default selected and option order; request has `expiresInDays: 90`; Never sends none and the select returns to 90; dialog text for 90 days and for never; list text for 12 days, today, never, expired (fake clock), revoked-and-expired
- [ ] 1.5 Backend tests unchanged: confirm `access.integration.test.ts` still covers no field = `expiresAt: null` and add the `expiresInDays: null` = `400` case if missing (no code change)

## 2. Docs and closing

- [ ] 2.1 `docs/api.md` (omitted = never; the form defaults to 90), `docs/ui.md` (token form and dialog), `docs/security.md` (one sentence on rotation), `CHANGELOG.md`
- [ ] 2.2 `pnpm check`, `pnpm build`
