import { useEffect, useState } from 'react';
import { suggestCategoryColor } from '../lib/categoryColors';
import { normalizeFinanceState } from '../lib/financeBackup';
import { type ProjectionMonth, toggleAccountReview } from '../lib/financeCalculations';
import { createId } from '../lib/ids';
import {
  clampVisibleMonthCount,
  type MonthlyValueImportEntry,
  parseDueDay,
  parseSortOrder,
} from '../lib/inputParsers';
import { buildInstallmentMonths } from '../lib/installmentMonths';
import {
  calculateAdjustedMonthlyValue,
  type MonthlyValueAdjustmentOperation,
} from '../lib/monthlyValueAdjustments';
import {
  type CardPurchaseInput,
  exceedsExtraBalance,
  getPurchaseLabel,
  type PurchaseMeta,
  subtractExtraBalance,
  toLocalDateKey,
} from '../lib/purchase';
import {
  sortAccountItems,
  sortCategories,
  suggestNextCategorySortOrder,
} from '../lib/sorting';
import { advanceWindow, getNextWindowStart } from '../lib/windowAdvance';
import {
  loadFinanceState,
  loadSelectedPlanningAccountId,
  saveFinanceState,
  saveSelectedPlanningAccountId,
} from '../storage/financeStorage';
import {
  type AccountItem,
  emptyFinanceState,
  type FinanceState,
  type MonthlyValue,
} from '../types/finance';

export function useFinanceState() {
  const [financeState, setFinanceState] = useState(emptyFinanceState);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategorySortOrder, setNewCategorySortOrder] = useState('');
  const [newCategoryPropagation, setNewCategoryPropagation] = useState('zero');
  const [newCategoryInstallmentEndDate, setNewCategoryInstallmentEndDate] =
    useState('');
  const [newCategoryColor, setNewCategoryColor] = useState('');
  const [newCategoryIsCreditCard, setNewCategoryIsCreditCard] = useState(false);
  const [newAccountName, setNewAccountName] = useState('');
  const [newAccountDueDay, setNewAccountDueDay] = useState('');
  const [newAccountCategoryId, setNewAccountCategoryId] = useState('');
  const [newSubscriptionName, setNewSubscriptionName] = useState('');
  const [newSubscriptionAmount, setNewSubscriptionAmount] = useState(0);
  const [newSubscriptionTag, setNewSubscriptionTag] = useState('');
  const [hasLoadedStoredState, setHasLoadedStoredState] = useState(false);
  const [selectedAccountItemId, setSelectedAccountItemId] = useState('');
  const sortedAccountItems = sortAccountItems(
    financeState.accountItems,
    financeState.categories,
  );
  const selectedAccountItem =
    financeState.accountItems.find(
      (accountItem) => accountItem.id === selectedAccountItemId,
    ) ?? sortedAccountItems[0];

  useEffect(() => {
    let isMounted = true;

    async function loadStoredState() {
      try {
        const storedState = await loadFinanceState();

        if (!isMounted) {
          return;
        }

        const currentDate = new Date();
        const advancedState = advanceWindow(
          storedState,
          currentDate.getFullYear(),
          (currentDate.getMonth() + 1) as FinanceState['settings']['windowStartMonth'],
        );

        setFinanceState(advancedState);

        const sortedAccounts = sortAccountItems(
          advancedState.accountItems,
          advancedState.categories,
        );
        const storedSelectedAccountId = await loadSelectedPlanningAccountId();
        const restoredAccountId = sortedAccounts.some(
          (accountItem) => accountItem.id === storedSelectedAccountId,
        )
          ? storedSelectedAccountId
          : null;

        setSelectedAccountItemId(restoredAccountId ?? sortedAccounts[0]?.id ?? '');
        setNewAccountCategoryId(sortCategories(advancedState.categories)[0]?.id ?? '');
      } catch {
        // load failure is silent — app starts empty
      } finally {
        if (isMounted) {
          setHasLoadedStoredState(true);
        }
      }
    }

    loadStoredState();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!hasLoadedStoredState) {
      return;
    }

    saveFinanceState(financeState).catch(() => {
      // save failure is silent
    });
  }, [financeState, hasLoadedStoredState]);

  useEffect(() => {
    if (!hasLoadedStoredState || !selectedAccountItemId) {
      return;
    }

    saveSelectedPlanningAccountId(selectedAccountItemId).catch(() => {
      // save failure is silent
    });
  }, [selectedAccountItemId, hasLoadedStoredState]);

  function updateMonthlySalary(value: number) {
    setFinanceState((currentState) => ({
      ...currentState,
      settings: {
        ...currentState.settings,
        monthlySalary: value,
      },
    }));
  }

  function updateCurrentMonthExtraBalance(value: number) {
    setFinanceState((currentState) => ({
      ...currentState,
      settings: {
        ...currentState.settings,
        currentMonthExtraBalance: value,
      },
    }));
  }

  function addCurrentMonthExtraBalance(amount: number) {
    setFinanceState((currentState) => ({
      ...currentState,
      settings: {
        ...currentState.settings,
        currentMonthExtraBalance:
          currentState.settings.currentMonthExtraBalance + amount,
      },
    }));
  }

  function updateSummaryVisibleMonthCount(value: string) {
    const numericValue = value.replace(/\D/g, '');

    if (!numericValue) {
      return;
    }

    setFinanceState((currentState) => ({
      ...currentState,
      settings: {
        ...currentState.settings,
        summaryVisibleMonthCount: clampVisibleMonthCount(Number(numericValue)),
      },
    }));
  }

  function updateCommitmentThreshold(
    settingKey: 'commitmentWarningThreshold' | 'commitmentDangerThreshold',
    value: string,
  ) {
    const parsed = parseInt(value.replace(/\D/g, ''), 10);
    const clamped = Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(100, parsed));

    setFinanceState((currentState) => ({
      ...currentState,
      settings: { ...currentState.settings, [settingKey]: clamped },
    }));
  }

  function updateCommitmentWarningThreshold(value: string) {
    updateCommitmentThreshold('commitmentWarningThreshold', value);
  }

  function updateCommitmentDangerThreshold(value: string) {
    updateCommitmentThreshold('commitmentDangerThreshold', value);
  }

  function updateCommitmentGoal(value: string) {
    const parsed = parseInt(value.replace(/\D/g, ''), 10);
    const clamped = Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(100, parsed));

    setFinanceState((currentState) => ({
      ...currentState,
      settings: { ...currentState.settings, commitmentGoal: clamped },
    }));
  }

  function replaceFinanceState(nextState: FinanceState) {
    const currentDate = new Date();
    const normalizedState = advanceWindow(
      normalizeFinanceState(nextState),
      currentDate.getFullYear(),
      (currentDate.getMonth() + 1) as FinanceState['settings']['windowStartMonth'],
    );
    const sortedCategories = sortCategories(normalizedState.categories);
    const sortedAccounts = sortAccountItems(
      normalizedState.accountItems,
      normalizedState.categories,
    );

    setFinanceState(normalizedState);
    setSelectedAccountItemId(sortedAccounts[0]?.id ?? '');
    setNewAccountCategoryId(sortedCategories[0]?.id ?? '');
    setNewCategoryName('');
    setNewCategorySortOrder('');
    setNewCategoryPropagation('zero');
    setNewCategoryInstallmentEndDate('');
    setNewCategoryColor('');
    setNewCategoryIsCreditCard(false);
    setNewAccountName('');
    setNewAccountDueDay('');
  }

  function createCategory() {
    const categoryName = newCategoryName.trim();

    if (!categoryName) {
      return;
    }
    const categoryId = createId('category');

    setFinanceState((currentState) => {
      const chosenSortOrder = newCategorySortOrder
        ? parseSortOrder(newCategorySortOrder)
        : suggestNextCategorySortOrder(currentState.categories);
      const hasConflict = currentState.categories.some(
        (category) => category.sortOrder === chosenSortOrder,
      );
      const shiftedCategories = hasConflict
        ? currentState.categories.map((category) =>
            category.sortOrder >= chosenSortOrder
              ? { ...category, sortOrder: category.sortOrder + 1 }
              : category,
          )
        : currentState.categories;
      return {
        ...currentState,
        categories: [
          ...shiftedCategories,
          {
            id: categoryId,
            color: newCategoryColor || suggestCategoryColor(currentState.categories),
            isCreditCard: newCategoryIsCreditCard ? true : undefined,
            installmentEndDate:
              newCategoryPropagation === 'installment'
                ? newCategoryInstallmentEndDate.trim()
                : undefined,
            name: categoryName,
            propagation:
              newCategoryPropagation === 'fixed' ||
              newCategoryPropagation === 'installment'
                ? newCategoryPropagation
                : 'zero',
            sortOrder: chosenSortOrder,
          },
        ],
      };
    });
    setNewAccountCategoryId((currentCategoryId) => currentCategoryId || categoryId);
    setNewCategoryName('');
    setNewCategorySortOrder('');
    setNewCategoryPropagation('zero');
    setNewCategoryInstallmentEndDate('');
    setNewCategoryColor('');
    setNewCategoryIsCreditCard(false);
  }

  function updateCategoryName(categoryId: string, name: string) {
    setFinanceState((currentState) => ({
      ...currentState,
      categories: currentState.categories.map((category) =>
        category.id === categoryId ? { ...category, name } : category,
      ),
    }));
  }

  function updateCategorySortOrder(categoryId: string, sortOrder: string) {
    const newSortOrder = parseSortOrder(sortOrder);
    setFinanceState((currentState) => {
      const hasConflict = currentState.categories.some(
        (category) => category.id !== categoryId && category.sortOrder === newSortOrder,
      );
      return {
        ...currentState,
        categories: currentState.categories.map((category) => {
          if (category.id === categoryId) {
            return { ...category, sortOrder: newSortOrder };
          }
          if (hasConflict && category.sortOrder >= newSortOrder) {
            return { ...category, sortOrder: category.sortOrder + 1 };
          }
          return category;
        }),
      };
    });
  }

  function updateCategoryPropagation(categoryId: string, propagation: string) {
    setFinanceState((currentState) => ({
      ...currentState,
      categories: currentState.categories.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              installmentEndDate:
                propagation === 'installment' ? category.installmentEndDate : undefined,
              propagation:
                propagation === 'fixed' || propagation === 'installment'
                  ? propagation
                  : 'zero',
            }
          : category,
      ),
    }));
  }

  function updateCategoryCreditCard(categoryId: string, isCreditCard: boolean) {
    setFinanceState((currentState) => ({
      ...currentState,
      categories: currentState.categories.map((category) =>
        category.id === categoryId
          ? { ...category, isCreditCard: isCreditCard ? true : undefined }
          : category,
      ),
    }));
  }

  function updateCategoryColor(categoryId: string, color: string) {
    setFinanceState((currentState) => ({
      ...currentState,
      categories: currentState.categories.map((category) =>
        category.id === categoryId ? { ...category, color } : category,
      ),
    }));
  }

  function updateCategoryInstallmentEndDate(categoryId: string, value: string) {
    setFinanceState((currentState) => ({
      ...currentState,
      categories: currentState.categories.map((category) =>
        category.id === categoryId
          ? { ...category, installmentEndDate: value }
          : category,
      ),
    }));
  }

  function deleteCategory(categoryId: string) {
    setFinanceState((currentState) => {
      const removedAccountIds = new Set(
        currentState.accountItems
          .filter((accountItem) => accountItem.categoryId === categoryId)
          .map((accountItem) => accountItem.id),
      );

      return {
        ...currentState,
        accountItems: currentState.accountItems.filter(
          (accountItem) => accountItem.categoryId !== categoryId,
        ),
        categories: currentState.categories.filter(
          (category) => category.id !== categoryId,
        ),
        monthlyValues: currentState.monthlyValues.filter(
          (monthlyValue) => !removedAccountIds.has(monthlyValue.accountItemId),
        ),
        paymentStatuses: currentState.paymentStatuses.filter(
          (paymentStatus) => !removedAccountIds.has(paymentStatus.accountItemId),
        ),
      };
    });

    if (newAccountCategoryId === categoryId) {
      setNewAccountCategoryId('');
    }
  }

  function createSubscription() {
    const subscriptionName = newSubscriptionName.trim();

    if (!subscriptionName || newSubscriptionAmount <= 0) {
      return;
    }

    setFinanceState((currentState) => ({
      ...currentState,
      subscriptions: [
        ...currentState.subscriptions,
        {
          amount: newSubscriptionAmount,
          id: createId('subscription'),
          name: subscriptionName,
          tag: newSubscriptionTag.trim() || undefined,
        },
      ],
    }));

    setNewSubscriptionName('');
    setNewSubscriptionAmount(0);
    setNewSubscriptionTag('');
  }

  function updateSubscriptionName(subscriptionId: string, name: string) {
    setFinanceState((currentState) => ({
      ...currentState,
      subscriptions: currentState.subscriptions.map((subscription) =>
        subscription.id === subscriptionId ? { ...subscription, name } : subscription,
      ),
    }));
  }

  function updateSubscriptionAmount(subscriptionId: string, amount: number) {
    setFinanceState((currentState) => ({
      ...currentState,
      subscriptions: currentState.subscriptions.map((subscription) =>
        subscription.id === subscriptionId ? { ...subscription, amount } : subscription,
      ),
    }));
  }

  function updateSubscriptionTag(subscriptionId: string, tag: string) {
    setFinanceState((currentState) => ({
      ...currentState,
      subscriptions: currentState.subscriptions.map((subscription) =>
        subscription.id === subscriptionId
          ? { ...subscription, tag: tag.trim() || undefined }
          : subscription,
      ),
    }));
  }

  function deleteSubscription(subscriptionId: string) {
    setFinanceState((currentState) => ({
      ...currentState,
      subscriptions: currentState.subscriptions.filter(
        (subscription) => subscription.id !== subscriptionId,
      ),
    }));
  }

  function createAccountItem() {
    const accountName = newAccountName.trim();
    const selectedCategory =
      financeState.categories.find(
        (category) => category.id === newAccountCategoryId,
      ) ?? sortCategories(financeState.categories)[0];

    if (!accountName || !selectedCategory) {
      return;
    }

    const accountItemId = createId('account');

    setFinanceState((currentState) => ({
      ...currentState,
      accountItems: [
        ...currentState.accountItems,
        {
          id: accountItemId,
          categoryId: selectedCategory.id,
          dueDay: parseDueDay(newAccountDueDay),
          name: accountName,
          sortOrder: 0,
        },
      ],
    }));
    setNewAccountDueDay('');
    setNewAccountName('');
    setSelectedAccountItemId(accountItemId);
  }

  function updateAccountName(accountItemId: string, name: string) {
    setFinanceState((currentState) => ({
      ...currentState,
      accountItems: currentState.accountItems.map((accountItem) =>
        accountItem.id === accountItemId ? { ...accountItem, name } : accountItem,
      ),
    }));
  }

  function updateAccountDueDay(accountItemId: string, dueDay: string) {
    setFinanceState((currentState) => ({
      ...currentState,
      accountItems: currentState.accountItems.map((accountItem) =>
        accountItem.id === accountItemId
          ? { ...accountItem, dueDay: parseDueDay(dueDay) }
          : accountItem,
      ),
    }));
  }

  function setAccountCategory(accountItemId: string, categoryId: string) {
    setFinanceState((currentState) => ({
      ...currentState,
      accountItems: currentState.accountItems.map((accountItem) =>
        accountItem.id === accountItemId ? { ...accountItem, categoryId } : accountItem,
      ),
    }));
  }

  function deleteAccountItem(accountItemId: string) {
    setFinanceState((currentState) => ({
      ...currentState,
      accountItems: currentState.accountItems.filter(
        (accountItem) => accountItem.id !== accountItemId,
      ),
      monthlyValues: currentState.monthlyValues.filter(
        (monthlyValue) => monthlyValue.accountItemId !== accountItemId,
      ),
      paymentStatuses: currentState.paymentStatuses.filter(
        (paymentStatus) => paymentStatus.accountItemId !== accountItemId,
      ),
    }));

    if (selectedAccountItemId === accountItemId) {
      setSelectedAccountItemId('');
    }
  }

  function updateMonthlyValue(
    accountItemId: string,
    projectionMonth: Pick<ProjectionMonth, 'month' | 'year'>,
    amount: number,
  ) {
    setMonthlyValueAmount(accountItemId, projectionMonth, amount);
  }

  function replaceMonthlyValues(
    accountItemId: string,
    entries: MonthlyValueImportEntry[],
  ) {
    setFinanceState((currentState) =>
      replaceMonthlyValuesForAccount(currentState, accountItemId, entries),
    );
  }

  function adjustMonthlyValue(
    accountItemId: string,
    projectionMonth: Pick<ProjectionMonth, 'month' | 'year'>,
    adjustmentAmount: number,
    operation: MonthlyValueAdjustmentOperation,
    installments = 1,
  ) {
    setFinanceState((currentState) => {
      const targetMonths =
        operation === 'add'
          ? buildInstallmentMonths(
              projectionMonth.year,
              projectionMonth.month,
              installments,
              currentState.settings.windowStartYear,
              currentState.settings.windowStartMonth,
            )
          : [projectionMonth];

      if (targetMonths.length === 0) {
        return currentState;
      }

      return {
        ...currentState,
        monthlyValues: targetMonths.reduce(
          (monthlyValues, targetMonth) =>
            adjustMonthlyValueAmount(
              monthlyValues,
              accountItemId,
              targetMonth,
              adjustmentAmount,
              operation,
            ),
          currentState.monthlyValues,
        ),
      };
    });
  }

  function addCardPurchase(purchase: CardPurchaseInput) {
    const meta = { id: createId('purchase'), date: toLocalDateKey(new Date()) };
    setFinanceState((currentState) => applyCardPurchase(currentState, purchase, meta));
  }

  function addExtraIncomePurchase(amount: number) {
    const meta = { id: createId('purchase'), date: toLocalDateKey(new Date()) };
    setFinanceState((currentState) =>
      applyExtraIncomePurchase(currentState, amount, meta),
    );
  }

  function createAccountItemAndSetValue(
    name: string,
    categoryId: string,
    dueDay: number,
    projectionMonth: Pick<ProjectionMonth, 'month' | 'year'>,
    amount: number,
  ) {
    const accountItemId = createId('account');

    setFinanceState((currentState) =>
      buildAccountItemWithValueState(
        currentState,
        accountItemId,
        name,
        categoryId,
        dueDay,
        projectionMonth,
        amount,
      ),
    );
    setSelectedAccountItemId(accountItemId);
  }

  function setMonthlyValueAmount(
    accountItemId: string,
    projectionMonth: Pick<ProjectionMonth, 'month' | 'year'>,
    amount: number,
  ) {
    setFinanceState((currentState) => {
      const existingValue = currentState.monthlyValues.find(
        (monthlyValue) =>
          monthlyValue.accountItemId === accountItemId &&
          monthlyValue.month === projectionMonth.month &&
          monthlyValue.year === projectionMonth.year,
      );

      if (!existingValue) {
        return {
          ...currentState,
          monthlyValues: [
            ...currentState.monthlyValues,
            {
              accountItemId,
              amount,
              month: projectionMonth.month,
              year: projectionMonth.year,
            },
          ],
        };
      }

      return {
        ...currentState,
        monthlyValues: currentState.monthlyValues.map((monthlyValue) =>
          monthlyValue === existingValue ? { ...monthlyValue, amount } : monthlyValue,
        ),
      };
    });
  }

  function toggleMonthlyPaymentStatus(
    accountItemId: string,
    projectionMonth: Pick<ProjectionMonth, 'month' | 'year'>,
  ) {
    setFinanceState((currentState) => {
      const existingStatus = currentState.paymentStatuses.find(
        (paymentStatus) =>
          paymentStatus.accountItemId === accountItemId &&
          paymentStatus.month === projectionMonth.month &&
          paymentStatus.year === projectionMonth.year,
      );

      if (!existingStatus) {
        return {
          ...currentState,
          paymentStatuses: [
            ...currentState.paymentStatuses,
            {
              accountItemId,
              isPaid: true,
              month: projectionMonth.month,
              year: projectionMonth.year,
            },
          ],
        };
      }

      return {
        ...currentState,
        paymentStatuses: currentState.paymentStatuses.map((paymentStatus) =>
          paymentStatus === existingStatus
            ? { ...paymentStatus, isPaid: !paymentStatus.isPaid }
            : paymentStatus,
        ),
      };
    });
  }

  function toggleMonthlyReviewStatus(
    accountItemId: string,
    projectionMonth: Pick<ProjectionMonth, 'month' | 'year'>,
  ) {
    setFinanceState((currentState) => ({
      ...currentState,
      paymentStatuses: toggleAccountReview(
        currentState.paymentStatuses,
        accountItemId,
        projectionMonth,
      ),
    }));
  }

  function advanceWindowMonth() {
    setFinanceState((currentState) => {
      const nextWindowStart = getNextWindowStart(currentState);

      return advanceWindow(currentState, nextWindowStart.year, nextWindowStart.month);
    });
  }

  return {
    actions: {
      addCurrentMonthExtraBalance,
      createAccountItem,
      createAccountItemAndSetValue,
      createCategory,
      createSubscription,
      deleteAccountItem,
      deleteCategory,
      deleteSubscription,
      setAccountCategory,
      setNewSubscriptionAmount,
      setNewSubscriptionName,
      setNewSubscriptionTag,
      setNewAccountCategoryId,
      setNewAccountDueDay,
      setNewAccountName,
      setNewCategoryColor,
      setNewCategoryInstallmentEndDate,
      setNewCategoryIsCreditCard,
      setNewCategoryName,
      setNewCategoryPropagation,
      setNewCategorySortOrder,
      setSelectedAccountItemId,
      addCardPurchase,
      addExtraIncomePurchase,
      adjustMonthlyValue,
      advanceWindowMonth,
      replaceFinanceState,
      replaceMonthlyValues,
      toggleMonthlyPaymentStatus,
      toggleMonthlyReviewStatus,
      updateAccountDueDay,
      updateAccountName,
      updateCommitmentDangerThreshold,
      updateCommitmentGoal,
      updateCommitmentWarningThreshold,
      updateCurrentMonthExtraBalance,
      updateCategoryColor,
      updateCategoryCreditCard,
      updateCategoryName,
      updateCategoryInstallmentEndDate,
      updateCategoryPropagation,
      updateCategorySortOrder,
      updateMonthlySalary,
      updateMonthlyValue,
      updateSubscriptionAmount,
      updateSubscriptionName,
      updateSubscriptionTag,
      updateSummaryVisibleMonthCount,
    },
    financeState,
    formState: {
      newAccountCategoryId,
      newAccountDueDay,
      newAccountName,
      newCategoryColor,
      newCategoryInstallmentEndDate,
      newCategoryIsCreditCard,
      newCategoryName,
      newCategoryPropagation,
      newCategorySortOrder,
      newSubscriptionAmount,
      newSubscriptionName,
      newSubscriptionTag,
    },
    selectedAccountItem,
    selectedAccountItemId,
  };
}

/** @internal */
export function buildAccountItemWithValueState(
  currentState: FinanceState,
  accountItemId: string,
  name: string,
  categoryId: string,
  dueDay: number,
  projectionMonth: Pick<ProjectionMonth, 'month' | 'year'>,
  amount: number,
): FinanceState {
  const newItem: AccountItem = {
    id: accountItemId,
    categoryId,
    dueDay,
    name: name.trim(),
    sortOrder: 0,
  };
  const withNewItem: FinanceState = {
    ...currentState,
    accountItems: [...currentState.accountItems, newItem],
  };

  if (amount <= 0) return withNewItem;

  return {
    ...withNewItem,
    monthlyValues: [
      ...withNewItem.monthlyValues,
      {
        accountItemId,
        amount,
        month: projectionMonth.month,
        year: projectionMonth.year,
      },
    ],
  };
}

/** @internal */
export function applyCardPurchase(
  state: FinanceState,
  { accountItemId, entries, invoice }: CardPurchaseInput,
  meta: PurchaseMeta,
): FinanceState {
  const accountName = state.accountItems.find(
    (item) => item.id === accountItemId,
  )?.name;
  const {
    windowStartMonth: month,
    windowStartYear: year,
    lastPurchaseChoice,
  } = state.settings;
  const amount =
    entries.reduce((cents, entry) => cents + Math.round(entry.amount * 100), 0) / 100;

  return {
    ...state,
    monthlyValues: entries.reduce(
      (monthlyValues, entry) =>
        adjustMonthlyValueAmount(
          monthlyValues,
          accountItemId,
          entry,
          entry.amount,
          'add',
        ),
      state.monthlyValues,
    ),
    purchases: [
      ...state.purchases,
      {
        ...meta,
        month,
        year,
        amount,
        method: 'card',
        label: getPurchaseLabel('card', accountName),
        accountItemId,
        accountName,
        installments: entries.length,
        invoiceMonth: entries[0]?.month,
        invoiceYear: entries[0]?.year,
      },
    ],
    settings: {
      ...state.settings,
      lastPurchaseChoice: {
        ...lastPurchaseChoice,
        method: 'card',
        accountItemId,
        invoice,
        installments: entries.length,
      },
    },
  };
}

/** @internal */
export function applyExtraIncomePurchase(
  state: FinanceState,
  amount: number,
  meta: PurchaseMeta,
): FinanceState {
  const { settings } = state;
  if (amount <= 0 || exceedsExtraBalance(amount, settings.currentMonthExtraBalance)) {
    return state;
  }

  return {
    ...state,
    purchases: [
      ...state.purchases,
      {
        ...meta,
        month: settings.windowStartMonth,
        year: settings.windowStartYear,
        amount,
        method: 'extra',
        label: getPurchaseLabel('extra'),
      },
    ],
    settings: {
      ...settings,
      currentMonthExtraBalance: subtractExtraBalance(
        settings.currentMonthExtraBalance,
        amount,
      ),
      lastPurchaseChoice: { ...settings.lastPurchaseChoice, method: 'extra' },
    },
  };
}

/** @internal */
export function replaceMonthlyValuesForAccount(
  currentState: FinanceState,
  accountItemId: string,
  entries: MonthlyValueImportEntry[],
): FinanceState {
  const replacedMonthKeys = new Set(
    entries.map(({ month, year }) => `${year}-${month}`),
  );
  const retainedValues = currentState.monthlyValues.filter(
    (monthlyValue) =>
      monthlyValue.accountItemId !== accountItemId ||
      !replacedMonthKeys.has(`${monthlyValue.year}-${monthlyValue.month}`),
  );

  return {
    ...currentState,
    monthlyValues: [
      ...retainedValues,
      ...entries.map((entry) => ({ ...entry, accountItemId })),
    ],
  };
}

function adjustMonthlyValueAmount(
  monthlyValues: MonthlyValue[],
  accountItemId: string,
  projectionMonth: Pick<ProjectionMonth, 'month' | 'year'>,
  adjustmentAmount: number,
  operation: MonthlyValueAdjustmentOperation,
) {
  const existingValue = monthlyValues.find(
    (monthlyValue) =>
      monthlyValue.accountItemId === accountItemId &&
      monthlyValue.month === projectionMonth.month &&
      monthlyValue.year === projectionMonth.year,
  );
  const nextAmount = calculateAdjustedMonthlyValue(
    existingValue?.amount ?? 0,
    adjustmentAmount,
    operation,
  );

  if (!existingValue) {
    return [
      ...monthlyValues,
      {
        accountItemId,
        amount: nextAmount,
        month: projectionMonth.month,
        year: projectionMonth.year,
      },
    ];
  }

  return monthlyValues.map((monthlyValue) =>
    monthlyValue === existingValue
      ? { ...monthlyValue, amount: nextAmount }
      : monthlyValue,
  );
}
