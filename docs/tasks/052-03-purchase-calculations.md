# Task 052-03: Purchase helper and state functions

Status: approved by the user on 2026-11-27.

Spec: `docs/specs/052-quick-purchase.md`
Plan: `docs/plans/052-quick-purchase-plan.md`, Task 3 (steps, interfaces and tests are defined there).

## Result

Done 2026-11-27.

- Added `src/lib/purchase.ts` (split, invoice month/availability, max installments, entry builder, preview formatter) with tests.
- Added `applyCardPurchase` / `applyExtraIncomePurchase` and actions `addCardPurchase` / `addExtraIncomePurchase` in `useFinanceState.ts`, reusing `adjustMonthlyValueAmount`.
- Validation: typecheck, biome ci, knip:all and full jest (241 tests) pass.
