# Task 052-04: Nova compra modal, entry point and docs

Status: approved by the user on 2026-11-27.

Spec: `docs/specs/052-quick-purchase.md`
Plan: `docs/plans/052-quick-purchase-plan.md`, Task 4 (steps, interfaces and tests are defined there).

## Result

Completed on 2026-11-27.

- Moved the `Pagamentos` filter chip styles to `choiceChipStyles` in
  `src/theme/sharedStyles.ts`; `CurrentMonthPaymentChecklist` uses them.
- Added `src/components/finance/QuickPurchaseModal.tsx` (`ModalShell`
  `Nova compra`: amount, `Pagar com` chips, `Cartão` and `Parcelas`
  selects, `Fatura` chips, installment preview, renda extra error, actions)
  reusing the Task 3 helpers from `src/lib/purchase.ts`.
- `SummaryScreen` shows a `cart-plus` button (`Nova compra`) left of the
  "+" in the balance panel; each opening remounts the modal with fresh state.
  `FinanceApp` passes `addCardPurchase` and `addExtraIncomePurchase`.
- Marked `applyCardPurchase` / `applyExtraIncomePurchase` as `@internal`
  (test-only exports) so `knip:production` passes.
- Updated README, `docs/app-context.md` and the spec status.
- Tests: `QuickPurchaseModal.test.tsx` (7 cases). `npm run check` and
  `npm run dup` pass (duplication 0.63%, no new clones).
