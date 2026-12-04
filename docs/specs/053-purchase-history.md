# Spec 053 - Purchase History

Status: Implemented

## Goal

Make `Nova compra` (spec 052) remember how the last purchase was paid, and keep
a record of every purchase so the user can see what went on each credit card
and on the extra income in the current month and in past months.

Example: in December the user buys R$ 2.340,45 on "Nubank" in 3 installments
and R$ 300,00 with extra income. `Resumo` shows a `Compras do mês` card with
`NU R$ 2.340,45` and `RE R$ 300,00`. Next time `Nova compra` opens, it is
already set to `Cartão de crédito`, `Nubank`, the same invoice, and `3x`.

## Why

- The user repeats the same card, invoice, and installments most of the time.
  Choosing them again on every purchase is wasted taps.
- Today a purchase leaves no trace (spec 052 non-goal): it only changes monthly
  values or the extra balance. The user wants to look back and know what was
  bought on each card and with extra income, per month, with the total.

## Context

- `QuickPurchaseModal` (`src/components/finance/QuickPurchaseModal.tsx`) is
  remounted with a new `key` on every opening, so all its state resets to
  defaults (first card, `Atual` when available, `1x`).
- Confirming calls `applyCardPurchase` or `applyExtraIncomePurchase` in
  `src/hooks/useFinanceState.ts`.
- `Histórico` keeps up to 12 past months (`MAX_HISTORY_ENTRIES = 12` in
  `src/lib/windowAdvance.ts`); a month enters history when the planning window
  advances. "Current month" in the app is the window start month.
- `Resumo` current view has a `Pagamentos do mês` shortcut card
  (`paymentShortcut*` styles in `SummaryScreen`) whose `Detalhes` opens
  `CurrentMonthPaymentChecklist` as a detail view: `FinanceApp` holds
  `isPaymentViewOpen` and swaps `SummaryScreen` for the detail component,
  which uses `DetailHeader` (`src/components/common/DetailHeader.tsx`) with a
  back button.
- The `.c12f` backup validators rebuild each entity from an explicit field
  allowlist; any new top-level field must be added to `validateFinanceState`
  and `normalizeFinanceState` in `src/lib/financeBackup.ts`, or it is dropped.

## Part 1 - Remember the last purchase choices

- After a confirmed purchase, save: payment method (`card` / `extra`), card
  account id, invoice (`current` / `next`), and installments. The amount is
  never remembered; it always starts at `0,00`.
- Storage: an optional `lastPurchaseChoice?: { method: 'card' | 'extra';
  accountItemId?: string; invoice?: 'current' | 'next'; installments?: number }`
  in `FinanceSettings`, so it is saved with the finance data and goes into the
  `.c12f` backup. It is written in the same state update as the purchase
  (inside `applyCardPurchase` / `applyExtraIncomePurchase`). Cancel/close does
  not save. `normalizeSettings` and `validateSettings` keep it only when its
  shape is valid and drop it otherwise (never fail the restore because of it);
  a missing field means no saved choice. Reset clears it. Older builds and the
  web companion drop it on restore until updated.
- Saving with `extra` keeps the previously saved card, invoice, and
  installments, so switching back to `Cartão de crédito` restores them.
- When the modal opens, start from the saved choice and fall back field by
  field when it no longer applies:
  - no saved choice → today's defaults (spec 052);
  - method `card` but no card categories exist → `Renda extra` (as today);
  - saved card no longer exists or its category is no longer a credit card →
    first card in sort order;
  - saved invoice `current` but `Atual` is not available for the chosen card
    (its current invoice is paid) → `Próxima`;
  - saved installments above the maximum for the chosen invoice → that
    maximum.
- The saved choice is already in the loaded finance state, so the modal reads
  it from `financeState.settings` when it mounts; no separate loading step.
- A restored choice may point to a card id that does not exist on this
  device's data; the fallback rules above cover it.

## Part 2 - Equal-width modal buttons

In `Nova compra`, `Cancelar` and `Lançar compra` take the same width (each
`flex: 1` in the `modalFormStyles.actions` row). Only this modal changes.

## Part 3 - Purchase records

### Data

Add `purchases: PurchaseRecord[]` to `FinanceState`:

```ts
type PurchaseRecord = {
  id: string;
  date: string;          // 'YYYY-MM-DD', device date at confirmation
  month: MonthNumber;    // window start month at confirmation
  year: number;
  amount: number;        // full purchase total
  method: 'card' | 'extra';
  label: string;         // 'NU', 'IP', 'RE' — snapshot at confirmation
  accountItemId?: string;  // card only
  accountName?: string;    // card only, snapshot
  installments?: number;   // card only
  invoiceMonth?: MonthNumber; // card only, first invoice month
  invoiceYear?: number;
};
```

- `applyCardPurchase` / `applyExtraIncomePurchase` append the record in the
  same state update that changes values, so value and record never diverge.
  The date and id come from the caller (hook, id via `createId` in
  `src/lib/ids.ts`), keeping the reducers pure and testable. If the window was
  advanced manually ahead of the device date, `month`/`year` still follow the
  window start; the `dd/mm` shown is the real date. A blocked extra purchase (exceeds balance) records nothing.
- A purchase belongs to the month in `month`/`year` and counts with its **full
  amount** there, even when split into installments (the installments already
  show in the card's monthly values).
- Records are snapshots: renaming or deleting a card or category does not
  change past records. Grouping uses `accountItemId` (card) or `extra`, and the
  stored `label` is what is shown.

### Label

Pure helper (e.g. in `src/lib/purchase.ts`):

- `Renda extra` → `RE`.
- Card name split on whitespace:
  - two or more words → first letter of each word, up to 3 letters
    (`Itaú Personnalité` → `IP`);
  - one word → first two letters (`Nubank` → `NU`);
- uppercase with `toLocaleUpperCase('pt-BR')`; accents are kept.
- Two cards can end up with the same label; this is accepted. They still show
  as separate rows because grouping is by account id.

### Retention

When the window advances (`advanceWindowOneStep`), drop records whose month is
more than 12 months before the new window start. This keeps the current month
plus the same 12 past months `Histórico` keeps.

### Backup and persistence

- Local persistence: `normalizeFinanceState` defaults a missing or non-array
  `purchases` to `[]`, so existing installs load unchanged.
- `.c12f`: export includes `purchases`; restore validates with an explicit
  allowlist (`validatePurchases`), dropping malformed records instead of
  throwing (unlike the other validators: a bad record must not block restoring
  the finance data). A record is malformed when `id`, `date`, `month`, `year`,
  `amount > 0`, `method`, or a non-empty `label` is missing or invalid; card
  fields are optional and kept only when valid. A backup without the field
  restores with `[]`. Records older than the retention limit are pruned at the
  next window advance, not on restore.
- Release note: older app builds and the web companion silently drop
  `purchases` on restore until they are updated.
- Reset (`buildResetFinanceState`) clears purchases.

## Part 4 - `Compras do mês` card in `Resumo`

Right below the `Pagamentos do mês` card, current month view only. Same card
pattern: reuse the `paymentShortcut*` styles (move to a shared style only if
the code-duplication policy requires it).

```
┌ Compras do mês ────────────────────────┐
│ R$ 3.120,45 · 3 compras       [Detalhes]│
│ NU ███████████████  R$ 2.340,45         │
│ IP ████             R$   480,00         │
│ RE ██               R$   300,00         │
└─────────────────────────────────────────┘
```

- Title `Compras do mês`; hint `R$ 3.120,45 · 3 compras` (`1 compra` in the
  singular).
- One row per source (card account or extra income), sorted by total
  descending: label, a horizontal bar, amount. Bar width = share of the month
  total. Bars are plain `View`s like `paymentProgressTrack` /
  `paymentProgressFill` (no chart library). Bar color `colors.accent`.
- No purchases this month: hint `Nenhuma compra neste mês.`, no bars, and
  `Detalhes` stays so past months are reachable.
- Hidden values: the total and every amount go through `maskCurrency`; labels,
  count, and bars stay visible.
- Tapping the card or `Detalhes` opens the detail view.

## Part 5 - `Compras` detail view

Opened like `Pagamentos`: `FinanceApp` gets an `isPurchaseViewOpen` flag and
renders a new `PurchaseHistoryView` (e.g.
`src/components/finance/PurchaseHistoryView.tsx`) in place of `SummaryScreen`.

```
← Compras
  dez/2026
  O que entrou no cartão e na renda extra.

 Total R$ 3.120,45
 NU ███████████████████  R$ 2.340,45  75%
 IP █████                R$   480,00  15%
 RE ███                  R$   300,00  10%

 04/12  [NU]  R$ 2.340,45   3x · Fatura jan/2027
 02/12  [RE]  R$   300,00
 01/12  [IP]  R$   480,00   1x · Fatura dez/2026

 MESES ANTERIORES
 nov/2026   NU · IP · RE        R$ 1.870,00  ▸
 out/2026   NU · RE             R$   940,10  ▸
```

- Header: `DetailHeader` with eyebrow `Compras`, title = current month label
  (`formatMonthLabel`), subtitle `O que entrou no cartão e na renda extra.`,
  back closes the view.
- Current month chart: same rows as the `Resumo` card plus the percentage.
- Current month list: newest first (by `date`, then insertion order). Each row:
  `dd/mm`, label badge, amount, and for card purchases
  `Nx · Fatura mmm/aaaa` (`formatMonthLabel` of the first invoice month).
  Extra income rows have no second part.
- `Meses anteriores`: one row per past month that has records, newest first:
  month label, the distinct labels joined with ` · ` (ordered by total
  descending), and the month total. Tapping expands that month's list in place
  (same row format); tapping again collapses. Multiple months may be open.
  Hidden when there are no past records.
- Empty current month: `Nenhuma compra neste mês.` in place of chart and list.
- Hidden values: every amount goes through `maskCurrency(value, valuesHidden)`.
  Percentages and labels stay visible.

## Approaches considered

1. **Records inside `FinanceState`, pruned on window advance, included in the
   backup** (chosen by the user). Survives phone change and restore; reuses the
   existing save path and the window-advance hook for retention.
2. Records in a separate AsyncStorage key, device only. Rejected: a restore or
   phone change loses the history, which defeats "consult later", and
   retention would need its own cleanup code.
3. Placing the view as a 4th `Resumo` pill, inside `Histórico`, or in
   `Gráficos`. Rejected: four pills do not fit (~40dp of text each on a 360dp
   phone); the user chose a new card below `Pagamentos do mês`.

## Decisions

- Taken with the user: card + extra income purchases (not the "+" extra income
  additions); identify cards by uppercase initials and extra income by `RE`;
  card below `Pagamentos do mês` with a detail view; installment purchases count
  their full amount in the purchase month; 12-month retention like `Histórico`;
  records in the finance data and backup; equal-width modal buttons.
- Taken with the user: the last purchase choice is also part of the finance
  data and the backup (in `settings`).
- Builder/author calls: one-word names use two
  letters; label collisions accepted; records are snapshots; bar width as share
  of total; no chart library; malformed backup records are dropped, not fatal;
  amounts masked in the `Resumo` card too.

## Non-goals

- No editing, deleting, or undoing a purchase record. Deleting would not revert
  the monthly values, so it is out of scope.
- No description/notes per purchase.
- Extra income additions via "+" are not recorded.
- No purchase data in `Gráficos` or `Histórico` cards.
- No new dependencies.

## Acceptance criteria

- After a purchase, reopening `Nova compra` shows the same method, card,
  invoice, and installments, with amount `0,00`; each fallback rule applies
  when the saved choice no longer fits.
- `Cancelar` and `Lançar compra` have the same width.
- Every confirmed purchase creates exactly one record with the full amount and
  the right label; a blocked extra purchase creates none.
- `Compras do mês` in `Resumo` shows the month total, count, and one bar per
  source; empty state when there are none.
- The detail view lists the current month and expandable past months, with
  hidden values masked.
- Records older than 12 months before the window start are removed on window
  advance.
- Records and the last purchase choice survive app restart and a backup
  export → restore; a backup without these fields restores.
- Biome, Knip, typecheck, and tests pass; README and `docs/app-context.md`
  updated per the repository standards.
