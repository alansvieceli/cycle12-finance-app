# App Context - Cycle12 Finance

## App Name

Cycle12 Finance

## Summary

Cycle12 Finance is a local-first personal finance projection app built with React Native, Expo, and TypeScript. It helps a single user control account bills, salary commitment, payments, and projected monthly surplus or shortfall across a rolling 12-month planning window.

The app replaces a personal spreadsheet workflow with a mobile-first experience focused on repeated monthly finance planning.

## Target Problem

The app is for a user who wants to:

- register expense categories and account items.
- project month-by-month expenses for the next 12 months.
- compare expenses against a fixed monthly salary.
- track paid and pending account items for the current month.
- see whether each month ends with surplus or shortfall.
- keep data private and stored only on the device.
- optionally protect app access with the device's enrolled biometrics.
- quickly hide all monetary values on screen without leaving the app.
- export and restore local backups when needed.

## Core Product Principles

- Local-first: there is no backend, login, remote sync, or cloud account.
- Optional security: biometric app lock is local-only and disabled by default.
- Privacy toggle: a session-only eye icon in the greeting row hides all monetary values across every tab until tapped again or the app is reopened.
- Android-first: validation and manual testing target Android emulator first.
- Simple and maintainable: avoid unnecessary dependencies and complex architecture.
- Finance-focused: UI changes should support fast scanning, monthly planning, and practical money decisions.
- Spec-first workflow: new behavior should be documented in specs, plans, and tasks before implementation.

## Core Data Concepts

- Category: a group for account items, such as a type of expense. A category can be marked as a credit card (`isCreditCard`, stored only as `true` or absent); its accounts are the cards offered by `Nova compra`. Marking a category whose propagation is not `zero` shows a warning, since installments added by purchases would be copied to future months.
- Account item: an expense or bill with a name, category, due day, and monthly values.
- Monthly value: the editable amount for an account item in a specific projected month.
- Salary: the fixed monthly income used for commitment and balance calculations.
- Current month extra balance: an extra amount that affects the current month projection. Added quickly via the cash button (`cash-plus`) in the Resumo balance panel or edited directly in Ajustes. Resets to zero automatically when the planning window advances.
- Payment status: the monthly status of an account item, holding its manual paid/unpaid state and whether its value was reviewed. Both are scoped to a single month and are discarded when that month leaves the planning window.
- Subscription: a recurring service with a single fixed monthly cost, such as a streaming plan. It has no due day, no per-month value, and no payment status, and it is deliberately kept out of every expense, payment, and balance calculation: that money is already counted in the account it is charged to, usually the credit card bill, so counting it again would inflate the month. It exists to answer how much the subscriptions cost per month, per year, how much of the salary they take, and which one costs the most. It also carries an optional free-text group (`tag`, e.g. `Streaming`, `IA`), used to cluster subscriptions in `Cadastros`, `Gráficos`, and `Histórico`; a blank or missing tag falls into a fixed `Outros` group. Grouping is exact-match on the trimmed tag, with no separate managed list of groups and no case normalization.
- Month history: a snapshot of each past month captured when the planning window advances, storing income, total expenses, per-category/per-account breakdowns, and the subscriptions total with its per-subscription breakdown. Up to 12 entries are kept. The subscription fields are optional, so months recorded before the feature existed keep loading and show an empty state.
- Visible month count: how many projection months appear in summary and charts, from 3 to 12 (values loaded from storage or a backup are clamped to 1-12).
- Rolling window: the app stores and displays 12 projected months starting from the saved current window month.
- Category propagation rule: defines how values are filled when the 12-month window advances.
- Backup file: a local `.c12f` JSON-based export with integrity validation.
- App lock settings: local app security settings that are separate from finance backup data.

## Primary Navigation

The app uses a fixed five-item bottom navigation:

- `Resumo`
- `Gráficos`
- `Planejar`
- `Cadastros`
- `Ajustes`

## Tab Responsibilities

### Resumo

`Resumo` is the main financial overview. It focuses on the current selected projection month and compact monthly indicators.

It shows:

- projected balance.
- salary commitment percentage and progress.
- monthly expense, paid, pending, an account-balance reconciliation value ("Saldo em conta" = received minus paid, blue when zero or positive and red when negative), and next due information (shown inside the payment shortcut card) when available.
- compact monthly summaries (Projeção), each showing the commitment goal status tag for that month (when a goal is configured).
- a shortcut to current-month payment tracking.
- a cash button (`cash-plus`) on the balance panel for quickly adding an extra amount to the current month income.
- a `Nova compra` cart button left of the "+" that opens a purchase modal (spec 052): `Valor da compra`, `Pagar com` (`Cartão de crédito` or `Renda extra`). By card it asks for the card (accounts in credit card categories), the invoice (`Atual` = window start month, offered only while that card is unpaid this month; `Próxima` = the following month) and `Parcelas` (1x up to the months left in the window), shows the per-installment value, and adds the split amounts (cents remainder on the first) to consecutive monthly values of that account without touching payment statuses. By `Renda extra` it subtracts the amount from the current month extra balance and is blocked with an error when the amount exceeds it. The card option is disabled with a hint when no category is marked as credit card.
- `Nova compra` opens with the last confirmed choice (method, card, invoice, installments; amount always `0,00`), saved in `settings.lastPurchaseChoice` and included in the backup, falling back field by field when it no longer applies. `Cancelar` and `Lançar compra` have equal width. Each confirmed purchase appends a `PurchaseRecord` (`purchases` in the finance state; date, window month/year, full amount, method, initials label such as `NU`/`IP`/`RE`, and for cards account, installments and first invoice month); blocked extra purchases record nothing. Records are snapshots, pruned on window advance to the current month plus 12 past months, exported and restored in the `.c12f` backup (malformed records are dropped on restore) and cleared by reset.
- below `Pagamentos do mês`, a `Compras do mês` card (spec 053): month total and count (`1 compra` singular), one bar per source sorted by total, `Nenhuma compra neste mês.` when empty; amounts are masked when values are hidden. The card or `Detalhes` opens the `Compras` detail view (back returns to Resumo; also reset when the tab changes): month total, bars with percentages, list newest first (`dd/mm`, label badge, amount, `Nx · Fatura mmm/aaaa` for cards) and `Meses anteriores`, one expandable row per past month with its labels and total.
- a "Alocação do salário" panel showing how the current month's available income is distributed across categories, with a leftover/over-budget indicator and an expandable per-category breakdown.
- a trend line comparing the current month's total expenses to the historical average (from the saved month history), with a direction arrow, percentage, and amount delta in a neutral informational color; shows an insufficient-data message when fewer than 2 history entries exist.
- a commitment goal indicator: when a `Meta de comprometimento` is configured (0-100%, default 70%, 0 = disabled), the current-month commitment bar shows a thin neutral vertical marker at the goal position, and a fixed-width colored status tag (`dentro da meta` / `quase na meta` / `acima da meta`) appears below the trend line, based on how the month's commitment ratio compares to the goal. This is separate from the existing alert-threshold color semaphore, which is unchanged.
- past month history accessible through the Histórico pill, showing income vs expenses cards with category, account, and subscription breakdown. Each expanded card offers `Categorias | Contas | Assinaturas`; the subscriptions tab lists that month's subscriptions grouped by their recorded tag (colored dot, group name, group total), with the overall recorded total in a footer row. That total is kept inside its own tab and never sits beside `RECEBIDO` and `PAGO`, because `PAGO` already includes the account the subscriptions are charged to and the two side by side would invite an incorrect sum. Entries recorded before subscription grouping existed show every subscription under `Outros`. When 2+ history entries exist, an overall average monthly spend summary is shown, and each expanded card's "Categorias" tab shows each category's variation versus its own historical average. Each card also shows the commitment goal status tag for that month (when a goal is configured).

`Resumo` should stay mostly read-only. It can open secondary views, but it should not become the main place for editing categories, accounts, or monthly values.

### Gráficos

`Gráficos` is a read-only analysis tab. It helps compare finance trends across the configured visible projection months.

It shows chart-based summaries such as:

- per-month income commitment. When a commitment goal is configured, the "Comprometimento por mês" chart also shows a single vertical neutral meta line across each bar at the goal position, plus a bottom legend (`meta NN%`).
- current-month category distribution.
- positive and negative monthly balance comparisons. "Saldo por mês" is a
  diverging horizontal bar list: one row per visible month with its label, a bar
  growing left from a center zero line for a shortfall and right for a surplus,
  and its formatted balance at the end of the row. Bar length is proportional to
  the largest absolute balance of the period. Above the list it shows summaries
  for the complete balance and for the sum of only negative balances across the
  visible period.
- two subscriptions panels. `Assinaturas por grupo` shows the monthly total,
  the yearly total (monthly times twelve), a footnote with how much of the
  salary they consume, and a donut with one slice per subscription group plus
  a legend. The salary share uses the salary alone and ignores the current
  month extra balance, since that amount is a one-off and would distort a
  recurring cost; when no salary is set the footnote points to `Ajustes`
  instead of a percentage. `Assinaturas por assinatura` shows only the
  monthly total and a donut with one slice per subscription, ordered by group
  then amount, so same-group slices sit together. Subscriptions and their
  group are registered in `Cadastros`, not here.

Charts are driven by existing finance calculation and chart data helpers.

### Planejar

`Planejar` is for editing monthly values for existing account items.

It focuses on:

- selecting an account item.
- viewing the 12-month planning window.
- editing full monthly values directly via an inline masked currency input.
- importing a pasted list of values for the selected account, starting at the current month, with an old-to-new preview before the supplied visible months are replaced.
- applying partial monthly adjustments via the adjustment button (`Ajustar valor`) on each month row, which opens a modal with add or subtract modes.
- applying addition adjustments across multiple consecutive months (installments) when the add mode is selected.
- a `Total dos 12 meses` footer summing the selected account's values across the whole planning window.
- marking the selected account as reviewed for the current month, through a button beside the account selector. Reviewed accounts also show the mark inside the selector list, and every mark clears itself when the planning window advances.

Account and category management do not belong in this tab; they live in `Cadastros`.

### Cadastros

`Cadastros` is the management area for finance structure.

It contains three internal sections, selected by a segmented control:

- `Categorias`.
- `Contas` (account items).
- `Assinaturas` (subscriptions).

It supports creating and editing account items, assigning categories, setting due days, and keeping category/account organization separate from month-by-month planning. Each category has a `Cartão de crédito` switch that marks it as a credit card for `Nova compra`.

The `Assinaturas` section lists subscriptions grouped under a header per tag (colored dot, group name, group total), group order and in-group order both by amount descending, with untagged subscriptions grouped under `Outros`. Creating or editing a subscription offers a row of tappable chips for every tag already used elsewhere, plus a free-text field for typing a new group; tapping a chip fills the field. The list's grouping freezes while a row is expanded, so editing an amount or tag does not move the row or its header until it closes.

The `Assinaturas` section holds registration only: a collapsible `Nova assinatura` form with name and monthly amount, and the list sorted by amount descending, where tapping a row expands it into editable name and amount fields plus a delete action. `Adicionar` stays disabled until the name is filled and the amount is greater than zero, and deleting asks for confirmation. The list order is frozen while a row is expanded, so editing an amount does not move the row mid-edit, and settles back to amount descending when the row closes. The totals and the distribution chart live in `Gráficos`.

### Ajustes

`Ajustes` contains global finance settings and local data actions.

It includes:

- salary.
- current month extra balance.
- visible month count.
- commitment warning and danger thresholds.
- commitment goal (`Meta de comprometimento`, 0-100%, default 70%, 0 = disabled), used to show goal-status indicators in Resumo, Projeção, Histórico, and the "Comprometimento por mês" chart. Does not change the alert-threshold color semaphore.
- 12-month window advance behavior.
- backup, restore, and reset data management.
- optional biometric app lock controls in the `Segurança` section.
- optional due-date reminder controls in the `Lembretes` section.
- app version shown as a discreet footer, read from the Expo app config.

Destructive actions, such as reset, should remain explicit and require confirmation.

The `Segurança` section lets the user enable `Bloquear com biometria` and choose `Bloquear após` timeout options. The feature is disabled by default. Enabling it requires enrolled biometrics and successful device authentication.

The `Lembretes` section lets the user enable `Lembrar vencimentos`, disabled by default. Enabling it requests OS notification permission; if denied, the toggle stays off and a hint explains permission must be granted in system settings. When enabled, the user picks `Avisar com antecedência` (0-7 days before the due date) and a reminder time (hour and minute).

## Secondary Views

### Pagamentos

`Pagamentos` is a secondary view opened from `Resumo`.

It is used to:

- view paid and pending totals for the current month.
- toggle current-month account items between paid and unpaid.
- add a new account item with a value for the current month.
- adjust (add or subtract) the value of an existing account item for the current month using the adjustment button (`Ajustar valor`) on each payment row.
- see which accounts had their current-month value reviewed in `Planejar`, through a read-only mark on each row. The mark uses the informational blue, since green already means paid on this screen.
- return to `Resumo` through a clear back action.

The header displays the current month and year. An `Adicionar conta` button opens a modal for creating an account item. The modal requires an existing category; if none exists, the button is disabled. New accounts created here set a value only for the current month; behavior in subsequent months follows the selected category's propagation rule.

It is not a sixth bottom navigation tab.

## Calculations and Behavior

The app calculates:

- monthly expenses.
- salary commitment percentage.
- projected monthly surplus or shortfall.
- paid and pending totals for the current month.
- chart-ready finance summaries.

Credit card bills are treated as manually editable monthly totals. The app does not connect to banks, cards, accounts, or external financial APIs.

All monetary input fields use a cash-register style mask: digits enter from the right as cents (`9`, `4`, `1` → `9,41`) and the display is always formatted in `pt-BR` (`9.412,34`). The user never types comma or thousand separators; backspace removes the rightmost digit. This applies to Planejar (inline values and the adjustment modal), Pagamentos (new account value and the adjustment modal), the Resumo quick-add extra modal, and the salary and extra balance fields in Ajustes. Amounts are capped at `999.999.999,99` and cannot be negative.

## Local Data and Backups

All finance data is stored locally on the device through AsyncStorage.

Optional app-lock settings and reminder settings are also stored locally, but they are not part of the `.c12f` finance backup payload.

Backup and restore behavior:

- export creates a portable `.c12f` file.
- restore validates file format, version, SHA-256 integrity hash, data shape, and internal references.
- restore preserves an optional category color when it is present in a valid backup.
- restore preserves the category credit card mark (`isCreditCard: true`); a backup without it restores the category unmarked.
- release note (spec 052): builds installed before the credit card mark drop it when they load or restore data that has it, so install the new APK before relying on the mark, including marks set through the web companion.
- corrupted or manually changed backup content is rejected.
- subscriptions are part of the payload; a backup created before the feature restores them as an empty list.
- reset clears local data and recreates only the default category and settings.

## App Lock

The app can optionally lock access with device biometrics.

Behavior:

- disabled by default.
- configured in `Ajustes` under `Segurança`.
- requires enrolled biometrics before it can be enabled.
- requires a successful biometric authentication before saving the enabled state.
- locks on cold start when enabled.
- locks after returning from background if the configured timeout has elapsed.
- uses the operating system authentication prompt, including supported biometric modality and system-owned fallback behavior.

If the device has no enrolled biometrics, the feature remains disabled.

This is not an account system and does not add a custom in-app PIN.

Uninstalling the app can remove local data from the device.

## Due Date Reminders

The app can optionally send local notifications about upcoming account due dates.

Behavior:

- disabled by default.
- configured in `Ajustes` under `Lembretes`.
- enabling requests OS notification permission; denial keeps the feature off and shows a hint to grant permission in system settings.
- on Android, notifications use a branded monochrome `12` small icon configured through `expo-notifications`.
- the user configures `daysBefore` (0-7, "no dia" to "7 dias antes") and a reminder time (hour and minute).
- when fired, a notification summarizes that day's pending accounts: `N conta(s) vencem em até X dia(s) — R$ Y pendente`, counting unpaid current-window account items with a value due within the configured window, and `Y` is their pending total.
- no notification is shown for days with no qualifying accounts.
- paid accounts and accounts with no value for the month never appear in reminders.
- scheduling is bounded to a rolling 14-day horizon and re-synced on app start, on settings change, on relevant finance data changes (accounts, due days, monthly values, payment statuses), and when the planning window advances.
- notification amounts always show real values; the `valuesHidden` eye toggle is session-only and does not affect OS notifications.

This is fully local (`expo-notifications`); no backend, account, or notification history is added.

## Branding

The app is identified as `Cycle12 Finance`.

Current branding uses:

- a dark premium finance UI theme with orange accents.
- the Cycle12 `12` logo for Android launcher icon and native splash screen.
- a white transparent Cycle12 `12` notification icon for Android notification tray branding.

## Technical Stack

- React Native 0.86 with Expo SDK 57.
- TypeScript.
- AsyncStorage for local persistence.
- Expo File System, Document Picker, Sharing, and Crypto for local backup/restore.
- Expo Local Authentication and Blur for optional app lock.
- Expo Notifications for optional local due-date reminders.
- Expo Splash Screen for native loading branding.
- React Native Gifted Charts for chart rendering.
- Jest/Expo with React Native Testing Library for tests.
- Biome recommended React/project rules for strict linting, formatting, and import organization; Knip validates both the complete workspace and strict production-only code/dependencies.
- Husky validates staged files before commits and enforces semantic commit messages in the `type: message` format.

## Project Constraints

- Do not add backend code.
- Do not add authentication.
- Do not add paid services.
- Do not add unnecessary dependencies.
- Keep the app local-first.
- Keep the project simple and maintainable.
- Target Android emulator first.

## Documentation Workflow for Agents

Before implementing app changes, read:

1. `AGENTS.md`
2. `CLAUDE.md`
3. `docs/app-context.md`
4. relevant files under `docs/standards/`
5. the active spec under `docs/specs/`
6. the corresponding plan under `docs/plans/`
7. approved tasks under `docs/tasks/`

When a change affects app behavior, navigation, data concepts, branding, local storage, backup/restore, or constraints, update this document according to `docs/standards/app-context-policy.md`.
