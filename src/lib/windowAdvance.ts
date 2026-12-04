import type {
  AccountItem,
  Category,
  FinanceState,
  MonthHistoryEntry,
  MonthlyValue,
  MonthNumber,
} from '../types/finance';
import { calculateSubscriptionsMonthlyTotal } from './subscriptions';

type MonthReference = {
  year: number;
  month: MonthNumber;
};

const WINDOW_MONTH_COUNT = 12;

/** @internal */
export function shouldAdvanceWindow(
  windowStartYear: number,
  windowStartMonth: MonthNumber,
  nowYear: number,
  nowMonth: MonthNumber,
): boolean {
  return (
    toMonthIndex({ year: nowYear, month: nowMonth }) >
    toMonthIndex({ year: windowStartYear, month: windowStartMonth })
  );
}

export function advanceWindow(
  state: FinanceState,
  nowYear: number,
  nowMonth: MonthNumber,
): FinanceState {
  if (
    !shouldAdvanceWindow(
      state.settings.windowStartYear,
      state.settings.windowStartMonth,
      nowYear,
      nowMonth,
    )
  ) {
    return state;
  }

  return advanceWindow(advanceWindowOneStep(state), nowYear, nowMonth);
}

export function getNextWindowStart(state: FinanceState): MonthReference {
  return addMonths(
    {
      year: state.settings.windowStartYear,
      month: state.settings.windowStartMonth,
    },
    1,
  );
}

function advanceWindowOneStep(state: FinanceState): FinanceState {
  const oldestMonth = {
    year: state.settings.windowStartYear,
    month: state.settings.windowStartMonth,
  };
  const nextWindowStart = addMonths(oldestMonth, 1);
  const newTrailingMonth = addMonths(oldestMonth, WINDOW_MONTH_COUNT);
  const monthlyValuesWithoutOldest = state.monthlyValues.filter(
    (monthlyValue) => !isSameMonth(monthlyValue, oldestMonth),
  );

  const historyEntry = buildHistoryEntry(state, oldestMonth);
  const updatedHistory = [historyEntry, ...(state.monthHistory ?? [])].slice(
    0,
    MAX_HISTORY_ENTRIES,
  );

  return {
    ...state,
    monthHistory: updatedHistory,
    monthlyValues: [
      ...monthlyValuesWithoutOldest,
      ...buildTrailingMonthValues(
        state.categories,
        state.accountItems,
        monthlyValuesWithoutOldest,
        newTrailingMonth,
      ),
    ],
    paymentStatuses: state.paymentStatuses.filter(
      (paymentStatus) => !isSameMonth(paymentStatus, oldestMonth),
    ),
    purchases: state.purchases.filter(
      (purchase) =>
        toMonthIndex(purchase) >= toMonthIndex(nextWindowStart) - MAX_HISTORY_ENTRIES,
    ),
    settings: {
      ...state.settings,
      windowStartYear: nextWindowStart.year,
      windowStartMonth: nextWindowStart.month,
      currentMonthExtraBalance: 0,
    },
  };
}

const MAX_HISTORY_ENTRIES = 12;

function buildHistoryEntry(
  state: FinanceState,
  oldestMonth: MonthReference,
): MonthHistoryEntry {
  const accountAmounts = state.accountItems.map((accountItem) => {
    const value = state.monthlyValues.find(
      (v) =>
        v.accountItemId === accountItem.id &&
        v.month === oldestMonth.month &&
        v.year === oldestMonth.year,
    );
    return { accountItem, amount: value?.amount ?? 0 };
  });

  const categoryMap = new Map(state.categories.map((c) => [c.id, c]));

  const categoryTotals = new Map<string, number>();
  for (const { accountItem, amount } of accountAmounts) {
    const prev = categoryTotals.get(accountItem.categoryId) ?? 0;
    categoryTotals.set(accountItem.categoryId, prev + amount);
  }

  const categories = Array.from(categoryTotals.entries()).map(([id, total]) => {
    const category = categoryMap.get(id);
    return {
      id,
      name: category?.name ?? id,
      color: category?.color,
      sortOrder: category?.sortOrder,
      total,
    };
  });

  const accounts = accountAmounts.map(({ accountItem, amount }) => ({
    id: accountItem.id,
    name: accountItem.name,
    categoryId: accountItem.categoryId,
    dueDay: accountItem.dueDay,
    amount,
  }));

  const totalExpenses = accountAmounts.reduce((sum, { amount }) => sum + amount, 0);

  // copied, not referenced, so editing or deleting a subscription later never
  // rewrites a month already recorded
  const subscriptions = state.subscriptions.map(({ amount, id, name, tag }) => ({
    amount,
    id,
    name,
    tag,
  }));

  return {
    month: oldestMonth.month,
    year: oldestMonth.year,
    totalIncome: state.settings.monthlySalary + state.settings.currentMonthExtraBalance,
    totalExpenses,
    categories,
    accounts,
    subscriptions,
    subscriptionsTotal: calculateSubscriptionsMonthlyTotal(state.subscriptions),
  };
}

function buildTrailingMonthValues(
  categories: Category[],
  accountItems: AccountItem[],
  monthlyValues: MonthlyValue[],
  newTrailingMonth: MonthReference,
): MonthlyValue[] {
  return accountItems.map((accountItem) => {
    const category = categories.find(
      (currentCategory) => currentCategory.id === accountItem.categoryId,
    );

    return {
      accountItemId: accountItem.id,
      amount: getPropagatedAmount(
        category,
        accountItem.id,
        monthlyValues,
        newTrailingMonth,
      ),
      month: newTrailingMonth.month,
      year: newTrailingMonth.year,
    };
  });
}

function getPropagatedAmount(
  category: Category | undefined,
  accountItemId: string,
  monthlyValues: MonthlyValue[],
  newTrailingMonth: MonthReference,
): number {
  if (!category || category.propagation === 'zero') {
    return 0;
  }

  if (
    category.propagation === 'installment' &&
    isAfterInstallmentEndDate(newTrailingMonth, category.installmentEndDate)
  ) {
    return 0;
  }

  return getMostRecentAccountAmount(accountItemId, monthlyValues);
}

function getMostRecentAccountAmount(
  accountItemId: string,
  monthlyValues: MonthlyValue[],
): number {
  const mostRecentValue = monthlyValues
    .filter((monthlyValue) => monthlyValue.accountItemId === accountItemId)
    .sort((left, right) => toMonthIndex(right) - toMonthIndex(left))[0];

  return mostRecentValue?.amount ?? 0;
}

function isAfterInstallmentEndDate(
  monthReference: MonthReference,
  installmentEndDate: string | undefined,
): boolean {
  if (!installmentEndDate) {
    return true;
  }

  const [yearText, monthText] = installmentEndDate.split('-');
  const year = Number(yearText);
  const month = Number(monthText);

  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return true;
  }

  return (
    toMonthIndex(monthReference) >
    toMonthIndex({
      year,
      month: month as MonthNumber,
    })
  );
}

function addMonths(
  monthReference: MonthReference,
  monthsToAdd: number,
): MonthReference {
  const date = new Date(monthReference.year, monthReference.month - 1 + monthsToAdd, 1);

  return {
    year: date.getFullYear(),
    month: (date.getMonth() + 1) as MonthNumber,
  };
}

function isSameMonth(
  value: Pick<MonthReference, 'month' | 'year'>,
  monthReference: MonthReference,
): boolean {
  return value.month === monthReference.month && value.year === monthReference.year;
}

function toMonthIndex(monthReference: Pick<MonthReference, 'month' | 'year'>): number {
  return monthReference.year * 12 + monthReference.month;
}
