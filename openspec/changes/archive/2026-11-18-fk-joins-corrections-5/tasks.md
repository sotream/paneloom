## 1. The two findings

- [x] 1.1 The shop seed: `regions.name` becomes `regions.market` in `seeds/shop.sql`, `seedSchemas.shop`, `seedCategoryValues.shop`, the scripted answers of `shop-revenue-by-region`, `shop-eu-revenue-filter` and `chat-join-add-widget`, and the checks of the first two; `seeds.integration.test.ts` checks the values, that `market` is not hidden and that its values are listed
- [x] 1.2 The chain rule in the shared join rules (`packages/model/src/prompt.ts`), the join versions 8 and 6 (`joinPromptVersions`, `PromptId`), the expectations of `join-prompt.test.ts` and `run-evals.test.ts` that pin the join prompt text and ids, and a test that the rule and its example are in every join prompt and no older join id is
- [x] 1.3 `docs/model.md` and `CHANGELOG.md`
