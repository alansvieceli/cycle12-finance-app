# Quick Purchase Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mark categories as credit card and register a purchase from `Resumo`
on a card (current/next invoice, split installments) or on the month's extra
income.

**Architecture:** One optional `Category.isCreditCard` field kept by backup
restore. A pure helper `src/lib/purchase.ts` computes installment amounts,
target months and preview text; pure state functions exported from
`useFinanceState.ts` apply a purchase; a new `QuickPurchaseModal` composed of
existing pieces is opened from `SummaryScreen`.

**Tech Stack:** React Native (Expo), TypeScript, Jest +
`@testing-library/react-native`, Biome, Knip, jscpd.

**Spec:** `docs/specs/052-quick-purchase.md` (read it with this plan; the
layout section there is binding).

## Global Constraints

- Only `isCreditCard: true` is ever stored; unmarking sets `undefined`.
- Copy (exact): `Cartão de crédito:`, `Parcelas de compras podem ser copiadas
  para meses futuros. Use propagação Zerado para cartões.`, `Nova compra`,
  `Valor da compra`, `Pagar com`, `Cartão de crédito`, `Renda extra`, `Cartão`,
  `Fatura`, `Atual · <mês>`, `Próxima · <mês>`, `Parcelas`, `Nx`,
  `Lançar compra`, `Cancelar`, `Marque uma categoria como cartão de crédito
  para lançar compras no cartão.`, `Valor maior que a renda extra do mês.`
- Money math in integer cents; remainder cents on the first installment.
- No new dependencies. No changes to payment statuses.
- No new 12+ line clones (`docs/standards/code-duplication-policy.md`).
- Commit messages are semantic (`feat:`, `test:`, `docs:`, `refactor:`).

## Review Focus

1. Float amounts like `2340.45` or `0.29` must convert to cents with rounding
   (`Math.round(total * 100)`), never truncation; installments always sum to
   the total exactly. → Task 3 test `split always sums to the total`.
2. Switching the invoice from `Atual` (max 12) to `Próxima` (max 11), or
   switching to a card whose current invoice is paid, must clamp `Parcelas` and
   move the invoice to `Próxima`. → Task 4 test `clamps installments when the
   invoice changes to next`.
3. A renda extra purchase exactly equal to the extra balance is allowed (only
   *greater* is blocked) and leaves the balance at 0. → Task 3 test.
4. Hidden values mask the preview (`3x de R$ ••••`) but never block entry. →
   Task 4 test.
5. Tiny totals with many installments (R$ 0,01 in 3x) produce `[0.01, 0, 0]`
   without negatives or NaN. → Task 3 test.

---

### Task 1: Credit card field survives storage and backup (052-01)

**Files:**
- Modify: `src/types/finance.ts` (`Category`)
- Modify: `src/lib/financeBackup.ts` (`validateCategories`, ~line 443)
- Test: `src/lib/financeBackup.test.ts`

**Interfaces:**
- Produces: `Category.isCreditCard?: boolean` (`true` or absent).

- [ ] **Step 1: Write failing tests** in `financeBackup.test.ts`, following
  the existing `preserves a category color across a backup round trip`:
  - `preserves the credit card mark across a backup round trip`: category with
    `isCreditCard: true` → restored categories `toEqual` the input.
  - `restores a backup without the credit card mark as not a card`: restored
    category has `isCreditCard` `undefined`.
  - `drops a non-true credit card mark`: payload category with
    `isCreditCard: 'yes'` (build the envelope from raw JSON so the hash
    matches) → restored `isCreditCard` is `undefined`.
  - `keeps the credit card mark when normalizing stored state`:
    `normalizeFinanceState` of a state with the mark keeps it.
- [ ] **Step 2: Run** `npx jest src/lib/financeBackup.test.ts` → the new
  round-trip and drop tests FAIL.
- [ ] **Step 3: Implement** the optional field in `Category` and, in
  `validateCategories`, `isCreditCard: category.isCreditCard === true ? true : undefined`.
- [ ] **Step 4: Run** the same command → PASS.
- [ ] **Step 5: Commit** `feat: keep credit card mark on categories`.

### Task 2: Credit card toggle and warning in `CategoryEditor` (052-02)

**Files:**
- Modify: `src/hooks/useFinanceState.ts` (new state + actions, `createCategory`)
- Modify: `src/components/finance/CategoryEditor.tsx`
- Modify: `src/screens/AccountsScreen.tsx` (pass new props)
- Test: `src/components/finance/CategoryEditor.test.tsx` (new)

**Interfaces:**
- Consumes: `Category.isCreditCard` (Task 1).
- Produces on `useFinanceState().actions`:
  `updateCategoryCreditCard(categoryId: string, isCreditCard: boolean): void`,
  `setNewCategoryIsCreditCard(value: boolean): void`; state
  `newCategoryIsCreditCard: boolean` (reset to `false` after create and on
  reset, like the other `newCategory*` fields).
- Produces on `CategoryEditorProps`: `newCategoryIsCreditCard: boolean`,
  `onChangeNewCategoryIsCreditCard: (value: boolean) => void`,
  `onChangeCategoryCreditCard: (categoryId: string, value: boolean) => void`.

- [ ] **Step 1: Write failing tests** in `CategoryEditor.test.tsx` (render
  like `MonthlyValueEditor.test.tsx`):
  - `shows the propagation warning for a non-zero credit card category`:
    expanded category with `propagation: 'fixed'`, `isCreditCard: true` → the
    warning text is visible.
  - `hides the warning when propagation is zero`: same with `'zero'` → absent.
  - `toggling the switch reports the new value`: press the
    `Cartão de crédito:` switch on an unmarked category →
    `onChangeCategoryCreditCard` called with `(id, true)`.
  - `create form shows the warning for a non-zero new card`:
    `newCategoryIsCreditCard: true`, `newCategoryPropagation: 'fixed'` →
    warning visible.
- [ ] **Step 2: Run** `npx jest src/components/finance/CategoryEditor.test.tsx` → FAIL.
- [ ] **Step 3: Implement** the hook state/actions
  (`updateCategoryCreditCard` stores `isCreditCard: value ? true : undefined`;
  `createCategory` adds `isCreditCard: newCategoryIsCreditCard ? true : undefined`),
  the switch row + warning in both the create form and the expanded area
  exactly as the spec's Part 1 layout, and the `AccountsScreen` wiring.
- [ ] **Step 4: Run** the test file and `npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `feat: mark categories as credit card`.

### Task 3: Purchase helper and state functions (052-03)

**Files:**
- Create: `src/lib/purchase.ts`, `src/lib/purchase.test.ts`
- Modify: `src/hooks/useFinanceState.ts` (pure exports + actions)
- Test: `src/hooks/useFinanceState.test.ts`

**Interfaces:**
- Consumes: `buildInstallmentMonths` (`src/lib/installmentMonths.ts`),
  `isAccountItemPaid` (`src/lib/financeCalculations.ts`), `maskCurrency`.
- Produces in `src/lib/purchase.ts`:
  - `type PurchaseInvoice = 'current' | 'next'`
  - `type PurchaseEntry = { month: MonthNumber; year: number; amount: number }`
  - `splitPurchaseAmount(total: number, installments: number): number[]`
  - `getInvoiceMonth(settings: FinanceSettings, invoice: PurchaseInvoice): { month: MonthNumber; year: number }`
    (`current` = window start, `next` = window start + 1)
  - `isCurrentInvoiceAvailable(state: FinanceState, accountItemId: string): boolean`
  - `getMaxPurchaseInstallments(invoice: PurchaseInvoice): number` (12 / 11)
  - `buildCardPurchaseEntries(settings: FinanceSettings, invoice: PurchaseInvoice, total: number, installments: number): PurchaseEntry[]`
  - `formatInstallmentPreview(amounts: number[], hidden: boolean): string`
- Produces in `useFinanceState.ts` (exported pure functions, like
  `buildAccountItemWithValueState`):
  - `applyCardPurchase(state: FinanceState, accountItemId: string, entries: PurchaseEntry[]): FinanceState`
    (adds each entry's amount to that month's value; creates the value when
    missing; payment statuses untouched)
  - `applyExtraIncomePurchase(state: FinanceState, amount: number): FinanceState`
    (subtracts; returns `state` unchanged when `amount <= 0` or
    `amount > currentMonthExtraBalance`)
  - actions `addCardPurchase(accountItemId, entries)` and
    `addExtraIncomePurchase(amount)` wrapping them with `setFinanceState`.

- [ ] **Step 1: Write failing tests** in `purchase.test.ts`:
  - `splitPurchaseAmount(2340.45, 3)` → `[780.15, 780.15, 780.15]`
  - `splitPurchaseAmount(100, 3)` → `[33.34, 33.33, 33.33]`
  - `splitPurchaseAmount(0.01, 3)` → `[0.01, 0, 0]`
  - `split always sums to the total`: for totals `[0.29, 19.99, 2340.45, 1000.01]`
    and n 1..12, `Math.round(sum * 100) === Math.round(total * 100)`.
  - `getInvoiceMonth` with window start Dec/2026: current → 12/2026, next → 1/2027.
  - `isCurrentInvoiceAvailable` false when the account has `isPaid: true` for
    the window start month, true otherwise.
  - `getMaxPurchaseInstallments`: current 12, next 11.
  - `buildCardPurchaseEntries(settings Nov/2026, 'next', 100, 3)` →
    `[{12/2026, 33.34}, {1/2027, 33.33}, {2/2027, 33.33}]`.
  - `formatInstallmentPreview([780.15, 780.15, 780.15], false)` →
    `3x de R$ 780,15`; `[33.34, 33.33, 33.33]` → `1x de R$ 33,34 + 2x de R$ 33,33`;
    hidden → `3x de R$ ••••` (uneven + hidden: `1x de R$ •••• + 2x de R$ ••••`).
  Format: compare against `currencyFormatter.format` output so non-breaking
  spaces match.
- [ ] **Step 2: Write failing tests** in `useFinanceState.test.ts`:
  - `applyCardPurchase` adds to an existing value and creates missing ones;
    `paymentStatuses` identical.
  - `applyExtraIncomePurchase`: balance 500, amount 200 → 300; amount 500 → 0;
    amount 500.01 → unchanged state.
- [ ] **Step 3: Run** `npx jest src/lib/purchase.test.ts src/hooks/useFinanceState.test.ts` → FAIL.
- [ ] **Step 4: Implement.** `splitPurchaseAmount`:
  `cents = Math.round(total * 100)`, `base = Math.floor(cents / n)`,
  first = `base + cents % n`, rest = `base`, divide by 100. Clamp `n` to
  `>= 1`. Entries use `buildInstallmentMonths` with the window start.
- [ ] **Step 5: Run** the same command → PASS.
- [ ] **Step 6: Commit** `feat: add quick purchase calculations`.

### Task 4: `Nova compra` modal, entry point and docs (052-04)

**Files:**
- Modify: `src/theme/sharedStyles.ts` (add `choiceChipStyles`)
- Modify: `src/components/finance/CurrentMonthPaymentChecklist.tsx` (use
  `choiceChipStyles` instead of local `filterButton*`/`filterRow`)
- Create: `src/components/finance/QuickPurchaseModal.tsx`,
  `src/components/finance/QuickPurchaseModal.test.tsx`
- Modify: `src/screens/SummaryScreen.tsx` (cart button + modal state)
- Modify: `src/FinanceApp.tsx` (pass the two actions)
- Modify: `README.md`, `docs/app-context.md`,
  spec 052 (status), `docs/tasks/052-04-*.md` (result)

**Interfaces:**
- Consumes: everything from Tasks 1–3.
- Produces:
  ```ts
  type QuickPurchaseModalProps = {
    financeState: FinanceState;
    onAddCardPurchase: (accountItemId: string, entries: PurchaseEntry[]) => void;
    onAddExtraIncomePurchase: (amount: number) => void;
    onClose: () => void;
    valuesHidden: boolean;
    visible: boolean;
  };
  ```
  `SummaryScreen` gains `onAddCardPurchase` and `onAddExtraIncomePurchase`
  props with the same types.

- [ ] **Step 1: Refactor chips.** Move the chip styles to
  `choiceChipStyles` and use them in `CurrentMonthPaymentChecklist`; run
  `npx jest` → existing tests PASS; commit `refactor: share choice chip styles`.
- [ ] **Step 2: Write failing tests** in `QuickPurchaseModal.test.tsx`
  (state: window Nov/2026, extra balance 500, card category `isCreditCard: true`
  with account `Nubank`, plus a non-card category):
  - `lists only accounts from credit card categories`.
  - `confirms a card purchase split across installments`: amount 100, card,
    `Próxima`, `3x` → `onAddCardPurchase('nubank', entries)` with the Task 3
    entries; preview `1x de R$ 33,34 + 2x de R$ 33,33` shown before confirm.
  - `hides Atual when the current invoice is paid`.
  - `clamps installments when the invoice changes to next`: `Atual` + `12x`,
    then press `Próxima` → selected `11x`.
  - `blocks a renda extra purchase above the balance`: 600 → error text shown,
    `Lançar compra` disabled, callback not called; 500 → called with 500.
  - `disables the card option without card categories`: hint shown,
    `Renda extra` selected.
  - `masks the preview when values are hidden`.
- [ ] **Step 3: Run** `npx jest src/components/finance/QuickPurchaseModal.test.tsx` → FAIL.
- [ ] **Step 4: Implement** the modal per the spec's Modal layout and rules
  (defaults: card option when any card exists, first card, `Atual` when
  available, `1x`; on card change re-evaluate `Atual` and clamp). Confirm
  calls the matching callback then `onClose`. Add the cart button in
  `balanceRow` per the spec's Entry point; open resets modal state. Wire
  `FinanceApp`.
- [ ] **Step 5: Run** the test file → PASS.
- [ ] **Step 6: Update docs**: README feature list, app context
  (Resumo `Nova compra`, Cadastros credit card mark, release note about the
  new APK), spec 052 status, task results.
- [ ] **Step 7: Verify** `npm run check` and `npm run dup` → all pass (report
  coverage and duplication output).
- [ ] **Step 8: Commit** `feat: add quick purchase from summary`.
