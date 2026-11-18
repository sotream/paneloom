## 1. Display order

- [x] 1.1 `displayOrder`, `naturalSort`, `compareNatural`, `compareText`, `largestFirst` in `@paneloom/catalog`; the frontend's `value-order.ts` imports the natural-order ones through `@paneloom/catalog/display-order`
- [x] 1.2 `buildTable` orders the rows by `displayOrder`; the SQL is unchanged
- [x] 1.3 Tests: catalog `display-order.test.ts` (largest first with stable ties, natural with an `orderBy` direction, measure order kept, other widgets keep the query's order) and the export's `buildTable` cases

## 2. Spec corrections

- [x] 2.1 `widget-export`, `audit-log` and `widget-inspector` deltas (no code change)

## 3. Other

- [x] 3.1 CHANGELOG (Fixed)
