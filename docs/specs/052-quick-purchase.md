# Spec 052 - Quick Purchase

Status: Implemented

## Goal

Let the user register a purchase in a few taps from `Resumo`: type the total,
choose whether it was paid with a credit card or with the current month's extra
income, and have the app add it to the right monthly values.

Example: supermarket, R$ 2.340,45, credit card "Nubank", next invoice, 3
installments → R$ 780,15 is added to "Nubank" in each of the next three months.

## Context

- There is no "credit card" entity. A card is an ordinary account item (for
  example "Nubank") inside a category, and its invoice for a month is that
  account's monthly value.
- "Invoice paid" is the existing monthly payment status (`isPaid`) of that
  account for that month.
- Spec 019 already adds a value to N consecutive months, but it adds the full
  entered value to each month (no division) and knows nothing about paid
  invoices. A purchase needs the total divided.
- `settings.currentMonthExtraBalance` is the current month's extra income
  (spec 031 added a quick "+" for it in `Resumo`).
- The web companion (`cycle12-finance-web`) will implement the same feature
  afterwards and needs the new category field to survive the `.c12f` round
  trip in both directions.

## Part 1 - Mark a category as credit card

- Add an optional field `isCreditCard?: boolean` to `Category`.
- Only `true` is stored. Unmarking removes the field (`undefined`), so
  categories that were never marked serialize exactly as today.
- Existing data and older backups have no field → no category is a card until
  the user marks it.
- Category management (`CategoryEditor` in
  `src/components/finance/CategoryEditor.tsx`, shown in `Cadastros`) gets a
  toggle labeled `Cartão de crédito`. Layout:
  - Place it in both the `Nova categoria` create form (`createForm`) and the
    expanded edit area of each category (`expandedContent`), as its own row
    right below the `Propagação` row (and, in the edit area, above
    `Excluir categoria`).
  - Reuse the switch row pattern already used in `Ajustes`
    (`SettingsScreen`, `Bloquear com biometria:`): a row with
    `alignItems: 'center'`, `flexDirection: 'row'`, `gap: 10` (`settingRow`),
    the label `Cartão de crédito:` in `colors.textSecondary` +
    `typography.bodySmall` with `flex: 1` (`inputLabel`), and a React Native
    `Switch` with `thumbColor` `colors.accent` when on / `colors.textSecondary`
    when off and `trackColor` `{ false: colors.surfaceMuted, true:
    colors.accent }`. No new component; the styles are local to
    `CategoryEditor` like the other editors.
  - No badge is added to the collapsed category row.
- Backup restore (`validateCategories` in `src/lib/financeBackup.ts`) keeps the
  field when it is `true` and drops any other value. The canonical hash is
  already computed over the raw payload, so no integrity change is needed.
- Local persistence must keep the field (it already spreads category fields;
  confirm with a test).
- When a category is marked as credit card and its propagation is not `zero`,
  show a warning right below the toggle row: `Parcelas de compras podem ser
  copiadas para meses futuros. Use propagação Zerado para cartões.` (`Zerado`
  is the visible label of the `zero` propagation option.) Style it as the
  existing hint text (`colors.textSecondary` + `typography.bodySmall`, same as
  `addButtonHint` in `CurrentMonthPaymentChecklist`); it disappears as soon as
  the propagation becomes `Zerado` or the toggle is turned off. The same
  warning applies in the create form, based on the propagation being chosen
  there. The app never changes
  propagation by itself. Reason: when the window advances, `fixed` (and
  `installment` before its end date) copies the last month's value forward, so
  an installment landing in the last window month would repeat forever.
- Release note: older installed builds still restore backups with the field but
  silently drop it. Install the new APK before relying on the mark through the
  web companion.

## Part 2 - Quick purchase

### Entry point

A `Nova compra` button in `Resumo` (`SummaryScreen`) on the current month view
(`activeView === 'current'`), inside the `balancePanel`, next to the existing
quick extra "+" (`addExtraButton`) from spec 031:

```
[Saldo projetado]
[R$ 1.240              ] [carrinho] [+]
```

- `balanceRow` keeps `justifyContent: 'space-between'`; the right side becomes
  a row (`flexDirection: 'row'`, `gap: 8`, `alignItems: 'center'`) holding the
  new button and then the existing "+", which stays the rightmost element.
- The new button uses the same 32×32 circular shape as `addExtraButton`
  (`borderRadius: 999`), but in the secondary look so the two actions are
  distinguishable: `backgroundColor: colors.surfaceMuted`, `borderWidth: 1`,
  `borderColor: colors.borderStrong`, icon `MaterialCommunityIcons`
  `cart-plus`, size 18, color `colors.textPrimary`.
- `accessibilityLabel="Nova compra"` (the button has no visible text, like
  the "+").
- Tapping it resets the modal state and opens the modal.

### Modal

Same modal pattern as spec 031 and the add-account modal in
`CurrentMonthPaymentChecklist`: `ModalShell` (`src/components/common/ModalShell.tsx`)
with `title="Nova compra"`, `closeOnOverlayPress`, default card width.

```
Nova compra
VALOR DA COMPRA
[            0,00            ]
PAGAR COM
( Cartão de crédito ) ( Renda extra )

-- when Cartão de crédito --
[ CARTÃO                     ▼ ]
[ Nubank  ● Cartões            ]
FATURA
( Atual · nov/2026 ) ( Próxima · dez/2026 )
[ PARCELAS                   ▼ ]
[ 3x                           ]
3x de R$ 780,15

[ Cancelar ]  [ Lançar compra        ]
```

Layout and reused pieces (no new shared component is needed):

- Field captions (`Valor da compra`, `Pagar com`, `Fatura`): the
  `modalFieldLabel` style from `CurrentMonthPaymentChecklist`
  (`colors.textSecondary`, `typography.label`, `marginBottom: 4`), placed
  above the field. `Cartão` and `Parcelas` do not need a caption because
  `SelectField` already renders its own label inside the trigger.
- Vertical spacing comes from `ModalShell`'s card `gap: 12`.
- `Valor da compra`: `EditableAmountInput` with `autoFocus` and `immediate`,
  styled like the spec 031 modal input (`modalFormStyles.input` +
  `textAlign: 'center'`, i.e. `modalInput` in `SummaryScreen`). Starts at
  `0,00`; same mask as today. The input itself is never masked by hidden
  values (same as spec 031).
- `Pagar com` and `Fatura` choices: the two-option chip row already used by the
  `Pagamentos` filter in `CurrentMonthPaymentChecklist` (`filterRow`,
  `filterButton`, `filterButtonActive`, `filterButtonText`,
  `filterButtonTextActive`: flex 1, min height 44, radius 16, active chip in
  `colors.accent` with `colors.accentText`). Chip text uses
  `adjustsFontSizeToFit` + `numberOfLines={1}` like the filter, so
  `Atual · nov/2026` fits. Month labels use `formatMonthLabel` from
  `src/lib/formatters.ts`. When `Atual` is hidden, the row shows only the
  selected `Próxima` chip.
- Disabled `Cartão de crédito` chip: `disabled` on the `Pressable`, styled like
  the disabled `Adicionar conta` button in `CurrentMonthPaymentChecklist`
  (`addButtonDisabled` / `addButtonTextDisabled`). The hint goes right below
  the `Pagar com` row in the `addButtonHint` style (`colors.textSecondary`,
  `typography.bodySmall`).
- `Cartão`: `SelectField` (`src/components/common/SelectField.tsx`) with
  `fieldLabel="Cartão"`, built like the `Conta` selector in
  `MonthlyValueEditor`: `sortAccountItems(...)` filtered to card categories,
  each option with `label` = account name, `sublabel` = category name,
  `color` = `getCategoryColor(categoryId, categories)`. No `marked` flag.
- `Parcelas`: `SelectField` with `fieldLabel="Parcelas"`, same pattern as the
  spec 019 installments selector in `MonthlyValueEditor` (options generated
  from 1 to the maximum, value as a string id). Option labels are `1x`, `2x`,
  … `12x`. Not a stepper; the app has no stepper control.
- Per-installment preview: one line right below `Parcelas`, styled like the
  spec 019 `installmentSummary` (`colors.textSecondary`,
  `typography.bodySmall`). Text `3x de R$ 780,15`; when there is a remainder,
  `1x de R$ 33,34 + 2x de R$ 33,33`. Amounts go through `maskCurrency(value,
  valuesHidden)`, so with hidden values it reads `3x de R$ ••••`. Hidden when
  `Parcelas` is 1 or the amount is 0.
- Renda extra error: `Valor maior que a renda extra do mês.` right above the
  actions, in the existing error text style (`colors.negativeText`,
  `typography.bodySmall`, as `importError` in `MonthlyValueEditor`).
- Actions: `modalFormStyles.actions` row with `Cancelar`
  (`modalFormStyles.cancelButton` / `cancelButtonText`) and `Lançar compra`
  (`modalFormStyles.confirmButton` / `confirmButtonText` with `flex: 1`, same
  as `modalConfirmButton` in `SummaryScreen`, orange `colors.accent`). The
  label stays `Lançar compra` (no amount in it, so nothing to mask). When
  confirmation is blocked (amount 0 or the Renda extra error), the button gets
  `disabled` and `opacity: 0.45`, the same disabled look as `ActionButton`.
- Hidden values: the purchase amount field behaves as in spec 031; only the
  per-installment preview is masked.
- Code placement: the builder should put the modal body in a new
  `src/components/finance/QuickPurchaseModal.tsx` (composed only of the pieces
  above) instead of growing `SummaryScreen` further; `SummaryScreen` keeps only
  the open/close state and the entry button, as it does for spec 031. Reuse
  the shared styles from `modalFormStyles`. Per
  `docs/standards/code-duplication-policy.md` (no new clones of 12+ lines),
  do not copy the `filterButton*` chip styles: move them from
  `CurrentMonthPaymentChecklist` into `src/theme/sharedStyles.ts` (for
  example a `choiceChipStyles` export) and use them from both places. The
  short hint/error text styles may stay local.

Rules:

- `Valor da compra`: must be > 0.
- `Pagar com`: `Cartão de crédito` or `Renda extra`.
- `Cartão`: account items whose category has `isCreditCard === true`, using the
  existing account sort order. When there are none, the `Cartão de crédito`
  option is disabled and a hint reads `Marque uma categoria como cartão de
  crédito para lançar compras no cartão.`; `Renda extra` is then preselected.
- `Fatura`:
  - `Atual` = the current month (window start). Shown only when the chosen
    account's payment status for the current month is not paid.
  - `Próxima` = the month after the current month. Always shown.
  - Default: `Atual` when available, otherwise `Próxima`.
- `Parcelas`: integer from 1 up to the months left in the 12-month window from
  the chosen invoice month (12 for `Atual`, 11 for `Próxima`). Default 1.
  Show the per-installment value below it (see layout above).
- `Renda extra`: no card, invoice, or installment fields; always a single
  payment.

### What confirming does

- Credit card:
  - Work in cents. `base = floor(totalCents / n)`, the remainder goes to the
    first installment. Example: 2.340,45 / 3 → 780,15 ×3; 100,00 / 3 → 33,34,
    33,33, 33,33.
  - Add each installment to the chosen account's monthly value in consecutive
    months starting at the chosen invoice month (reuse
    `buildInstallmentMonths`). The existing add action applies the same amount
    to every month, so the first (possibly larger) installment needs a
    per-month add or a new finance action that takes per-month amounts.
  - Never change payment statuses.
- Renda extra:
  - Subtract the amount from `currentMonthExtraBalance`.
  - If the amount is greater than the current extra balance, block
    confirmation and show `Valor maior que a renda extra do mês.`
- Close the modal; `Resumo` reflects the new values immediately.

### Pure helper

Add a pure, unit-tested helper (for example `src/lib/purchase.ts`) that
splits the total into installment amounts and returns the target months. The
UI only collects input and calls a finance action.

## Approaches considered

1. **Reuse each app's existing installment and extra-income logic, adding a
   small split helper** (chosen). Smallest change; follows how the web
   companion already ports mobile rules.
2. A shared package used by both apps. Rejected: the web design deliberately
   avoids a shared package, and it is a lot of setup for one small helper.
3. Pre-filling the `Planejar` adjustment. Rejected: it adds the full value to
   each month, does not know paid invoices, and needs more taps.

## Non-goals

- No purchase list, history, description, or undo. A purchase only changes
  monthly values or the extra balance.
- No installments for `Renda extra`.
- No automatic credit card detection by category name.
- No new dependencies.

## Acceptance criteria

- A category can be marked/unmarked as credit card, and the mark survives app
  restart and a backup export → restore.
- A backup without the field still restores; a backup with `isCreditCard: true`
  restores it.
- Marking a non-`zero` category as credit card shows the propagation warning.
- Card purchase with N installments adds the split amounts to N consecutive
  months from the chosen invoice; cents remainder on the first.
- `Atual` is not offered when the current month invoice of the chosen card is
  paid.
- Installments cannot exceed the months left in the window.
- Extra income purchase subtracts from the extra balance and is blocked when it
  exceeds it.
- Biome, Knip, typecheck, and tests pass; README/app context updated per the
  repository standards.
