## 1. Frontend

- [x] 1.1 In `packages/frontend/src/messages.ts`, under `CSV_HINT`, add `export const CSV_UPLOAD_HINT = \`${CSV_HINT} Paneloom keeps a copy: later changes to your file won't show here until you replace it.\`;`. Leave `CSV_HINT` as it is.
- [x] 1.2 In `packages/frontend/src/screens/Sources.tsx`, in `UploadForm`: pass `help={CSV_UPLOAD_HINT}` to `FileInput`, delete the line `<Notice>The file is stored in this server's sandbox database. Formulas are not run.</Notice>`, and fix the import (`CSV_HINT` goes if unused; `Notice` stays for errors). Do not touch `ReplaceFile.tsx`.

## 2. Tests

- [x] 2.1 In `packages/frontend/test/sources.test.tsx`, describe "upload a CSV": expect the new hint in "shows the hint, chooses a file and prefills the name"; in "uploads", replace the Notice assertion with one that the dialog holds no `.pl-notice`. `packages/frontend/test/replace-file.test.tsx` must pass unchanged.
- [ ] 2.2 (tester) In `packages/backend/test/tester-review-fixes-ui.integration.test.ts`, "Upload CSV: a human Name ...": assert that the dialog has no `.pl-notice`, and rename the test (it says "the sandbox sentence as an info notice").

## 3. Docs and checks

- [x] 3.1 In `docs/ui.md`, "Upload CSV" paragraph: remove the sentence about the `info` `Notice`; give the new hint for upload and say that "Replace file" keeps the shorter one (`CSV_UPLOAD_HINT`, `CSV_HINT`).
- [x] 3.2 Run the checks of the `verify` skill, including `pnpm -r typecheck`.

## 4. At archive

- [ ] 4.1 In `openspec/specs/source-screens/spec.md`, "Replace the file of a CSV source", step 1: change `with the hint of "Upload CSV" (` to `with the limits hint (`.
