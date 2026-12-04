# Purchase History Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `Nova compra` remembers the last method/card/invoice/installments,
every purchase is recorded, and `Resumo` shows a `Compras do mês` card that
opens a `Compras` detail view with the current month and past months.

**Architecture:** Two new pieces of finance data (`FinanceState.purchases`,
`FinanceSettings.lastPurchaseChoice`) kept by local storage and `.c12f`
backup, pruned on window advance. Pure helpers in `src/lib/purchase.ts`; the
existing pure reducers `applyCardPurchase` / `applyExtraIncomePurchase` append
the record and save the choice in the same update. UI: modal initial state from
a pure resolver, a shared bars component, a summary card and a detail view
wired like `Pagamentos`.

**Tech Stack:** React Native (Expo), TypeScript, Jest +
`@testing-library/react-native`, Biome, Knip, jscpd.

**Spec:** `docs/specs/053-purchase-history.md` (binding for copy and layout;
read it with this plan).

## Global Constraints

- Copy (exact): `Compras do mês`, `Compras`, `O que entrou no cartão e na
  renda extra.`, `Nenhuma compra neste mês.`, `Meses anteriores`, `Detalhes`,
  `Total`, `<N> compras` / `1 compra`, `Nx · Fatura <mmm/aaaa>`, label `RE`.
- Money math in integer cents (`Math.round(value * 100)`).
- Every amount shown goes through `maskCurrency(value, valuesHidden)`; labels,
  counts, percentages and bars stay visible.
- Restore never fails because of `purchases` or `lastPurchaseChoice`: invalid
  records/fields are dropped.
- No new dependencies, no chart library, no new 12+ line clones
  (`docs/standards/code-duplication-policy.md`).
- **Do not commit.** The user confirms commits explicitly; leave changes in the
  working tree. Suggested messages are given per task for later.
- `src/lib/financeBackup.test.ts` has the user's uncommitted tests; keep them.
  Only remove the duplicated `normalizeFinanceState,` import line (it breaks
  typecheck).

## Review Focus

1. A purchase confirmed at 23:30 local time must store that local day, not the
   UTC next day. → Task 2 test `toLocalDateKey uses the local date`.
2. A saved choice pointing to a deleted/unmarked card, a now-paid `Atual`, or
   too many installments must fall back field by field, never crash or select
   a missing card. → Task 2 tests for `resolveInitialPurchaseChoice`.
3. A backup with a malformed purchase record or a malformed
   `lastPurchaseChoice` still restores the rest. → Task 1 tests.
4. App closed for several months: multi-step window advance prunes correctly
   and keeps the record exactly 12 months before the new window start. →
   Task 1 test.
5. Totals and shares computed from float amounts (`0.1 + 0.2`) must be exact
   in cents. → Task 2 test `summarizes in cents`.

---

### Task 1: Data model, storage, backup and retention (053-01)

**Files:**
- Modify: `src/types/finance.ts` (new types, `FinanceSettings`,
  `FinanceState`, `emptyFinanceState`)
- Modify: `src/lib/purchase.ts` (import `PurchaseInvoice` from types instead
  of declaring it; update its other importers)
- Modify: `src/lib/financeBackup.ts` (`normalizeFinanceState`,
  `normalizeSettings`, `validateSettings`, `validateFinanceState`, new
  `validatePurchases`, `buildResetFinanceState`)
- Modify: `src/lib/windowAdvance.ts` (`advanceWindowOneStep`)
- Modify: `src/lib/financeStateFixtures.ts` (add `purchases: []`)
- Test: `src/lib/financeBackup.test.ts`, `src/lib/windowAdvance.test.ts`

**Interfaces:**
- Produces (in `src/types/finance.ts`):
  ```ts
  export type PurchaseMethod = 'card' | 'extra';
  export type PurchaseInvoice = 'current' | 'next';
  export type PurchaseRecord = {
    id: string; date: string; month: MonthNumber; year: number;
    amount: number; method: PurchaseMethod; label: string;
    accountItemId?: string; accountName?: string; installments?: number;
    invoiceMonth?: MonthNumber; invoiceYear?: number;
  };
  export type LastPurchaseChoice = {
    method: PurchaseMethod; accountItemId?: string;
    invoice?: PurchaseInvoice; installments?: number;
  };
  // FinanceSettings.lastPurchaseChoice?: LastPurchaseChoice
  // FinanceState.purchases: PurchaseRecord[]
  ```

- [ ] **Step 1: Write failing tests** in `financeBackup.test.ts`:
  - `round-trips purchases and the last purchase choice`: state with one card
    and one extra record plus `lastPurchaseChoice: { method: 'card',
    accountItemId, invoice: 'next', installments: 3 }` → restored `purchases`
    and `settings.lastPurchaseChoice` `toEqual` the input.
  - `restores a backup without purchases`: payload without the fields →
    `purchases` `[]`, `lastPurchaseChoice` `undefined`.
  - `drops malformed purchase records`: raw payload with
    `[valid, { id: 'x', amount: -1 }, 'junk']` → only `valid` restored, no throw.
  - `drops a malformed last purchase choice`: `{ method: 'cash' }` →
    `undefined`, rest of settings restored.
  - `normalizes stored state without purchases`: `normalizeFinanceState` of a
    state missing `purchases` → `[]`.
- [ ] **Step 2: Write failing tests** in `windowAdvance.test.ts`:
  - `prunes purchases older than 12 months before the new window start`:
    window start 2026-12, records for 2025-12, 2026-01, 2026-12; advance to
    2027-01 (cutoff 2026-01) → 2025-12 dropped, 2026-01 and 2026-12 kept.
  - `prunes across a multi-month advance`: advance 3 months at once → same
    cutoff rule against the final window start.
- [ ] **Step 3: Run** `npx jest src/lib/financeBackup.test.ts src/lib/windowAdvance.test.ts` → new tests FAIL.
- [ ] **Step 4: Implement.** Types as above. `validatePurchases` follows the
  allowlist style of `validateSubscriptions` but filters instead of throwing;
  required: string `id`, `YYYY-MM-DD` `date`, valid `month`/`year`,
  `amount > 0`, `method` in the union, non-empty `label`; optional card fields
  kept only when valid. `lastPurchaseChoice` kept only when `method` is valid;
  its optional fields kept only when valid (installments integer 1–12).
  Retention in `advanceWindowOneStep`: keep records whose month index is
  `>= newStartIndex - 12`. Reset clears both.
- [ ] **Step 5: Run** the same tests, then `npm run typecheck` → PASS.
- Suggested commit: `feat: store purchase records and last purchase choice`.

### Task 2: Purchase helpers and recording reducers (053-02)

**Files:**
- Modify: `src/lib/purchase.ts`, `src/lib/purchase.test.ts`
- Modify: `src/hooks/useFinanceState.ts` (`applyCardPurchase`,
  `applyExtraIncomePurchase`, actions)
- Test: `src/hooks/useFinanceState.test.ts`

**Interfaces:**
- Consumes: Task 1 types; `createId` (`src/lib/ids.ts`);
  `isCurrentInvoiceAvailable`, `getMaxPurchaseInstallments`,
  `getInvoiceMonth` (existing).
- Produces in `src/lib/purchase.ts`:
  - `getPurchaseLabel(method: PurchaseMethod, accountName?: string): string`
  - `toLocalDateKey(date: Date): string` → `'YYYY-MM-DD'` in local time.
  - `type PurchaseSourceTotal = { key: string; label: string; total: number; share: number }`
    (`key` = `accountItemId` or `'extra'`; `share` 0–1).
  - `summarizePurchasesBySource(records: PurchaseRecord[]): PurchaseSourceTotal[]`
    sorted by total desc.
  - `sumPurchases(records: PurchaseRecord[]): number`
  - `getMonthPurchases(records: PurchaseRecord[], year: number, month: MonthNumber): PurchaseRecord[]`
    newest first (`date` desc; same date → later array index first).
  - `type PastPurchaseMonth = { year: number; month: MonthNumber; records: PurchaseRecord[]; total: number; labels: string[] }`
  - `groupPastPurchaseMonths(records: PurchaseRecord[], current: { year: number; month: MonthNumber }): PastPurchaseMonth[]`
    months before `current`, newest first; `records` via the same order as
    `getMonthPurchases`; `labels` distinct, ordered by source total desc.
  - `type ResolvedPurchaseChoice = { method: PurchaseMethod; accountItemId: string; invoice: PurchaseInvoice; installments: number }`
  - `resolveInitialPurchaseChoice(state: FinanceState, cards: AccountItem[]): ResolvedPurchaseChoice`
    (`cards` = card accounts already sorted; `accountItemId` `''` when none).
  - `type CardPurchaseInput = { accountItemId: string; entries: PurchaseEntry[]; invoice: PurchaseInvoice }`
  - `type PurchaseMeta = { id: string; date: string }`
- Produces in `useFinanceState.ts`:
  - `applyCardPurchase(state: FinanceState, purchase: CardPurchaseInput, meta: PurchaseMeta): FinanceState`
  - `applyExtraIncomePurchase(state: FinanceState, amount: number, meta: PurchaseMeta): FinanceState`
  - actions `addCardPurchase(purchase: CardPurchaseInput): void`,
    `addExtraIncomePurchase(amount: number): void` (build meta with
    `createId('purchase')` and `toLocalDateKey(new Date())`).

- [ ] **Step 1: Write failing tests** in `purchase.test.ts`:
  - labels: `Nubank`→`NU`, `Itaú Personnalité`→`IP`,
    `Banco do Brasil Ourocard`→`BDB`, `  inter  `→`IN`, `nu`→`NU`,
    method `extra`→`RE`, single-letter name `C`→`C`.
  - `toLocalDateKey uses the local date`: `new Date(2026, 11, 31, 23, 30)` →
    `'2026-12-31'`.
  - `summarizes in cents`: records `0.1` and `0.2` on the same card →
    total `0.3` exactly; shares of `[300 NU, 100 RE]` → `0.75`, `0.25`; sorted
    desc; two cards with the same label stay separate entries.
  - `getMonthPurchases` order and month filter; `groupPastPurchaseMonths`
    excludes current/future months, newest first, labels by total desc.
  - `resolveInitialPurchaseChoice`: no saved choice → spec 052 defaults;
    saved `card`/`next`/`3` → returned as is; saved card missing → first card;
    saved card whose category is no longer a card (not in `cards`) → first
    card; saved `current` with that card's current invoice paid → `next`;
    saved `installments: 12` with `next` → `11`; saved `card` but `cards`
    empty → `extra`; saved `extra` → `extra` with saved card fields resolved
    for later switching.
- [ ] **Step 2: Write failing tests** in `useFinanceState.test.ts` (update
  existing `applyCardPurchase`/`applyExtraIncomePurchase` calls to the new
  signatures):
  - card purchase appends one record (full amount, label, accountName,
    installments = entries length, invoice month/year = first entry, month/year
    = window start, meta id/date) and sets `lastPurchaseChoice`.
  - extra purchase appends a `RE` record and sets `method: 'extra'` keeping the
    previous card/invoice/installments.
  - blocked extra purchase (exceeds balance) leaves state unchanged (no record,
    no choice change).
- [ ] **Step 3: Run** `npx jest src/lib/purchase.test.ts src/hooks/useFinanceState.test.ts` → FAIL.
- [ ] **Step 4: Implement** the helpers and reducers. Update callers
  (`SummaryScreen` / `QuickPurchaseModal` prop types) only enough to compile;
  the modal behavior change is Task 3.
- [ ] **Step 5: Run** the tests, `npm run typecheck` → PASS.
- Suggested commit: `feat: record purchases and remember last choice`.

### Task 3: Modal starts from the last choice; equal buttons (053-03)

**Files:**
- Modify: `src/components/finance/QuickPurchaseModal.tsx`
- Modify: `src/screens/SummaryScreen.tsx` (prop types if needed)
- Test: `src/components/finance/QuickPurchaseModal.test.tsx`

**Interfaces:**
- Consumes: `resolveInitialPurchaseChoice`, `CardPurchaseInput` (Task 2).
- Produces: `QuickPurchaseModalProps.onAddCardPurchase: (purchase: CardPurchaseInput) => void`.

- [ ] **Step 1: Write failing tests:**
  - `opens with the saved choice`: settings with `lastPurchaseChoice` for the
    second card, `next`, `3` → that card, `Próxima` selected, `3x`, amount
    `0,00`.
  - `falls back when the saved card is gone`: saved id not in accounts →
    first card selected.
  - `confirms with the chosen invoice`: confirm → `onAddCardPurchase` called
    with `{ accountItemId, entries, invoice }`.
  - `cancel and confirm buttons share the width`: both pressables' flattened
    style has `flex: 1`.
- [ ] **Step 2: Run** `npx jest src/components/finance/QuickPurchaseModal.test.tsx` → FAIL.
- [ ] **Step 3: Implement:** initial `useState` values from
  `resolveInitialPurchaseChoice(financeState, cards)`; `Cancelar` style
  `[modalFormStyles.cancelButton, { flex: 1 }]` via a local style (same as
  `confirmButton`).
- [ ] **Step 4: Run** the test file and `npm run typecheck` → PASS.
- Suggested commit: `feat: reopen quick purchase with the last choice`.

### Task 4: `Compras do mês` card and `Compras` detail view; docs (053-04)

**Files:**
- Create: `src/components/finance/PurchaseSourceBars.tsx`
- Create: `src/components/finance/PurchaseSummaryCard.tsx`
- Create: `src/components/finance/PurchaseHistoryView.tsx`
- Modify: `src/screens/SummaryScreen.tsx` (render card below the
  `Pagamentos do mês` shortcut; new prop `onOpenPurchases: () => void`)
- Modify: `src/FinanceApp.tsx` (`isPurchaseViewOpen`, render the view instead
  of `SummaryScreen`, mirroring `isPaymentViewOpen`)
- Modify: `README.md`, `docs/app-context.md`, spec status → `Implemented`
- Test: `src/components/finance/PurchaseSummaryCard.test.tsx`,
  `src/components/finance/PurchaseHistoryView.test.tsx`

**Interfaces:**
- Consumes: Task 2 helpers; `DetailHeader`, `formatMonthLabel`, `maskCurrency`.
- Produces:
  - `PurchaseSourceBars({ sources: PurchaseSourceTotal[]; showShare: boolean; valuesHidden: boolean })`
    — one row per source: label, bar (`View` width = `share * 100%`,
    `colors.accent`, track like `paymentProgressTrack`), masked amount, and
    `NN%` when `showShare`.
  - `PurchaseSummaryCard({ purchases: PurchaseRecord[]; current: { year: number; month: MonthNumber }; onOpen: () => void; valuesHidden: boolean })`
  - `PurchaseHistoryView({ purchases: PurchaseRecord[]; current: { year: number; month: MonthNumber }; onClose: () => void; valuesHidden: boolean })`

- [ ] **Step 1: Write failing tests:**
  - card: `shows total, count and one bar per source` (`R$ 3.120,45 · 3
    compras` text and labels `NU`, `IP`, `RE`); `1 compra` singular;
    `shows the empty state` (`Nenhuma compra neste mês.` and `Detalhes`
    present); `masks amounts when hidden` (no `R$ 2.340,45`, labels visible);
    pressing `Detalhes` calls `onOpen`.
  - view: current month rows show `04/12`, `NU`, `3x · Fatura jan/2027`; extra
    row has no `Fatura`; `Meses anteriores` lists `nov/2026` with
    `NU · IP · RE` and total; pressing it reveals that month's rows and
    pressing again hides them; section absent with no past records; empty
    current month text; back calls `onClose`.
- [ ] **Step 2: Run** `npx jest src/components/finance/Purchase` → FAIL.
- [ ] **Step 3: Implement** per spec Parts 4–5. Card reuses `paymentShortcut*`
  look; if copying those styles would create a 12+ line clone, move them to
  `src/theme/sharedStyles.ts` and use from both. Whole card is the
  `Pressable` (like the payments shortcut). `current` = window start
  (`settings.windowStartYear/Month`).
- [ ] **Step 4: Update docs:** `README.md` and `docs/app-context.md` describe
  remembered choice, purchase records (12-month retention, in backup), the
  card and the view; spec status `Implemented`.
- [ ] **Step 5: Run** `npm run check` and `npm run dup` → PASS.
- Suggested commit: `feat: show monthly purchases in resumo`.
