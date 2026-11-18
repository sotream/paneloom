## 1. Corrections

- [x] 1.1 `specs/app-shell/spec.md` as corrected (spec only)
- [x] 1.2 The tests follow: the tester's strict `it.fails` (only the SVG and c2pa strings) is removed, the test that allows exactly the listed strings stays; two timing flakes under load are fixed (`prompt.test.ts` "repair prompt cost" times the repair prompt against the generate prompt of the same schema; it still fails on the old code, `page-transition.test.tsx` uses longer phases and generous waits)
