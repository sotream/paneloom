Implementation starts only after the owner approves this change and after the `searchable-select` implementation (#718) is merged. Each part is one commit on its own branch, squash merged: the implementer (1, 2), the tester (3), the closing (4).

Rules for every part: no AI attribution in a commit or pull request; no new dependency; no API or storage change; no real credential, test values only, never read `.env` files; no billed model run; prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`; services bound to 127.0.0.1 and stopped after the run, and `ps` checked for an orphan `cli.js serve` under your worktree before you report.

## 1. Design system (implementer)

- [x] 1.1 `packages/design-system/src/SearchableSelect.tsx`: the `leading` option of "A first option outside the sections" (first row with no query, in no section, never a result, a normal option for keys, check and `aria-selected`). Without `leading` nothing changes; the existing SearchableSelect tests pass untouched.
- [x] 1.2 `packages/design-system/src/Dialog.tsx`: `type="currency"` per "Dialog type currency" (440, `dialog`, `dirty`, focus by `data-autofocus`); add it to the type comment and `initialFocus`.
- [x] 1.3 Unit tests (`packages/design-system/test/`) for every scenario of the two requirements that a DOM test can decide.
- [x] 1.4 Stories: in `SearchableSelect.stories.tsx` the currency example open (Figma 617:24376), the "peso" results (617:24738) and the empty message; a `currency` Dialog story with the field and the dashboards line (617:24338); both themes and a 375 px frame. `pnpm --filter @paneloom/storybook a11y` (axe, both themes) and the layout check pass with no new allowlist entry; `packages/storybook/test/storybook.test.ts` passes.
- [x] 1.5 `docs/design-system.md`: `leading` in the `SearchableSelect` row, the `currency` Dialog type.

## 2. Currency field and dialog (implementer, `packages/frontend`)

- [x] 2.1 `src/currencies.ts` (replaced, pure): the List One copy (header comment with the amendment number and date; `VED` and any other left-out code named in a comment), `currencyOptions(stored)` (rows, labels, trailing with the symbol in `bdi`, terms of symbol and region names), `suggestedCurrencies(language)`, `currencyMatch` (case and accents ignored), `currencyExample(code | null)` (through `formatValue`), per the `sources-screen` requirements of this change from "The currency list" to "The currency hint".
- [x] 2.2 `src/screens/Sources.tsx`: `CurrencySelect` becomes `SelectInput searchable` with `leading` "None — show plain numbers", `suggested`, `sectionLabels` "Suggested" / "All currencies", `searchLabel` "Search currencies", `noMatch` "No currencies match “<query>”.", `valueText` "<code> · <label>", and the live hint; Connect → Advanced and Upload CSV keep its place. `CurrencyDialog` per "The Currency dialog", "The dashboards a currency change touches" and "Saving a source's currency" (`type="currency"`, the title with curly quotes, the dashboards line with its request, Save only on change). The ⋯ item reads "Currency…". `src/messages.ts`: the new texts; remove `CURRENCY_COMMON`, `CURRENCY_OTHERS` and the old hint.
- [x] 2.3 Unit tests: `currencies.test.ts` for "The list is sound" and every rule of those requirements (labels, trailing, the code-only case, suggested with `uk-UA`, `en-US`, `de-DE`, `eo`, search by code, name, symbol, country and accents, None never a result, the examples for USD, UAH, JPY, KWD and None, a stored `HRK`); `currency.test.tsx` and the Sources tests updated for the new field and dialog (dashboards line with 0, 2 and 5 dashboards and a failed list, Save without a change, a failed save, `{ currency: null }`). Existing tests pass, updated only where they pin the native currency select or the old texts. `pnpm check` and `pnpm build`.
- [x] 2.4 `CHANGELOG.md` entry under `[Unreleased]`.

## 2b. Follow-up #723 (implementer, `packages/frontend`)

- [x] 2b.1 `currencies.ts` and `Sources.tsx`: the trailing text of a row is the code only (no `bdi` symbol); the symbol stays in the search terms. `currencyExample`/hint: for "None" the hint is "Money values show as plain numbers: 1,240.5", for a currency "Formatting only, nothing is converted. Example: <example>". `messages.ts` updated. Unit tests updated (trailing for UAH, USD, AED, AFN; "₴" still finds UAH; both hints). `CHANGELOG.md` line. `pnpm check` and `pnpm build`.

## 3. Tester (black-box, from the specs only)

- [x] 3.1 From `specs/` of this change only, without reading the implementation diff, through the UI against a test server: every scenario of `sources-screen` (add with a currency and with None, the Advanced placement, change, back to None, viewer and editor, the stored `HRK` source set through the API, the rows and sections for `uk-UA` and `en-US`, search "peso", "uah", "₴", "ukraine", "germany", "bolivar", "none", the hint examples, the dialog with 0, 2 and 5 dashboards, the failed list, cancel, save with no change, the failed save) and "A source card" "The menu" and "Token mode". (Ticked at archive: tester #720.)
- [x] 3.2 In a browser (`A11Y_BROWSER` set; the suites skip silently without it): "Keyboard only", "Escape with the menu open", "Both themes and a phone" (1440 and 375 px, light and dark, axe with the menu open, no horizontal scroll), and the `form-components` and `dialog-notice` scenarios of this change. (Ticked at archive: tester #720.)

- [x] 3.3 Tester, after 2b.1 is merged: "Labels, trailing texts and the trigger" (code only), "Currency search" for "₴", "The examples" and "The example follows the choice" (the "None" hint), from the specs only. (Ticked at archive: tester #726 (after #728).)

## 4. Closing

- [x] 4.1 The orchestrator posts the answer and batches the designer's questions of `design.md` on #716; a changed answer is a later delta. The owner answered his two questions on 2026-11-25 (design.md). (Ticked at archive: posted on #716 on 25 November; the issue is closed as completed, and a changed answer is a later delta.)
- [x] 4.2 After merge: archive after `searchable-select`, `alerts-ui`, `alerts-ui-corrections`, `alerts-review-448`, `share-ui` and `report-dialog-prefilled`; remove the worktrees and branches. (Ticked at archive: archived after `searchable-select`, `alerts-ui`, `alerts-ui-corrections`, `alerts-review-448` and `report-dialog-prefilled`; `share-ui` is not archived yet (its hand check 5.3 is open), so its MODIFIED "A source card" of `source-screens` is refreshed to this change's text in the same pull request.)
