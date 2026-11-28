# Task 052-01: Credit card field survives storage and backup

Status: approved by the user on 2026-11-27.

Spec: `docs/specs/052-quick-purchase.md`
Plan: `docs/plans/052-quick-purchase-plan.md`, Task 1 (steps, interfaces and tests are defined there).

## Result

- Added optional `Category.isCreditCard` (`true` or absent) in `src/types/finance.ts`.
- `validateCategories` keeps only a literal `true`, so backups without the mark or with a non-true value restore as not a card; `normalizeFinanceState` already spreads the category and keeps the mark.
- Added 4 tests in `src/lib/financeBackup.test.ts` (round trip, missing mark, non-true mark, normalize).
- Tests: focused suite, typecheck, biome and full `npm test` pass.
