## 1. Spec

- [x] 1.1 This change (proposal, tasks, deltas), approved by the owner

## 2. Frontend

- [x] 2.1 SSL mode Default hint; the untrusted-certificate sentence (`messages.ts`)
- [x] 2.2 The cost guard note: removed from the Sources card, a paragraph of the Test connection success Notice (`Sources.tsx`, `api.ts`)
- [x] 2.3 `cost` refusal without numbers (`error-codes.ts`)
- [x] 2.4 "Edit widget" instead of Retry for the refusal, none for a viewer (`canvas/index.tsx`, `WidgetShell` `errorAction`)
- [x] 2.5 Tests for each

- [x] 2.6 The Connect-form MySQL note line needs `POST /sources/test` to return `capabilities`; this WAITS for `mysql-adapter` 3.5 (the Connect Type control). Not done here

## 3. Closing

- [x] 3.1 `pnpm check`, `pnpm build`, a11y and layout checks, the tester's browser suites with `A11Y_BROWSER`; the tester lines that change are listed in the pull request
- [x] 3.2 `docs/ui.md` where it names the changed texts
