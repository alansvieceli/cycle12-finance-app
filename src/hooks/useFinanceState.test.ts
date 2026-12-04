import { emptyFinanceState } from '../types/finance';
import {
  applyCardPurchase,
  applyExtraIncomePurchase,
  buildAccountItemWithValueState,
  replaceMonthlyValuesForAccount,
} from './useFinanceState';

const baseState = {
  ...emptyFinanceState,
  categories: [
    { id: 'cat-1', name: 'Moradia', sortOrder: 0, propagation: 'zero' as const },
  ],
};

const meta = { id: 'purchase-1', date: '2026-06-15' };
const projectionMonth = { month: 6 as const, year: 2026 };

describe('buildAccountItemWithValueState', () => {
  it('adds a new account item to state', () => {
    const result = buildAccountItemWithValueState(
      baseState,
      'acc-1',
      'Aluguel',
      'cat-1',
      5,
      projectionMonth,
      0,
    );
    expect(result.accountItems).toHaveLength(1);
    expect(result.accountItems[0]).toMatchObject({
      id: 'acc-1',
      name: 'Aluguel',
      categoryId: 'cat-1',
      dueDay: 5,
      sortOrder: 0,
    });
  });

  it('trims whitespace from name', () => {
    const result = buildAccountItemWithValueState(
      baseState,
      'acc-1',
      '  Internet  ',
      'cat-1',
      10,
      projectionMonth,
      0,
    );
    expect(result.accountItems[0].name).toBe('Internet');
  });

  it('adds a monthly value when amount > 0', () => {
    const result = buildAccountItemWithValueState(
      baseState,
      'acc-1',
      'Aluguel',
      'cat-1',
      5,
      projectionMonth,
      1200,
    );
    expect(result.monthlyValues).toHaveLength(1);
    expect(result.monthlyValues[0]).toMatchObject({
      accountItemId: 'acc-1',
      month: 6,
      year: 2026,
      amount: 1200,
    });
  });

  it('does not add a monthly value when amount is 0', () => {
    const result = buildAccountItemWithValueState(
      baseState,
      'acc-1',
      'Aluguel',
      'cat-1',
      5,
      projectionMonth,
      0,
    );
    expect(result.monthlyValues).toHaveLength(0);
  });

  it('preserves existing account items and monthly values', () => {
    const stateWithExisting = {
      ...baseState,
      accountItems: [
        {
          id: 'acc-existing',
          name: 'Existente',
          categoryId: 'cat-1',
          dueDay: 1,
          sortOrder: 0,
        },
      ],
      monthlyValues: [
        { accountItemId: 'acc-existing', month: 6 as const, year: 2026, amount: 500 },
      ],
    };
    const result = buildAccountItemWithValueState(
      stateWithExisting,
      'acc-new',
      'Nova',
      'cat-1',
      15,
      projectionMonth,
      200,
    );
    expect(result.accountItems).toHaveLength(2);
    expect(result.monthlyValues).toHaveLength(2);
  });
});

describe('replaceMonthlyValuesForAccount', () => {
  const stateWithMonthlyValues = {
    ...baseState,
    accountItems: [
      {
        categoryId: 'cat-1',
        dueDay: 5,
        id: 'acc-1',
        name: 'Aluguel',
        sortOrder: 0,
      },
      {
        categoryId: 'cat-1',
        dueDay: 10,
        id: 'acc-2',
        name: 'Internet',
        sortOrder: 1,
      },
    ],
    monthlyValues: [
      { accountItemId: 'acc-1', amount: 100, month: 6 as const, year: 2026 },
      { accountItemId: 'acc-1', amount: 200, month: 7 as const, year: 2026 },
      { accountItemId: 'acc-1', amount: 300, month: 8 as const, year: 2026 },
      { accountItemId: 'acc-2', amount: 50, month: 6 as const, year: 2026 },
    ],
    paymentStatuses: [
      {
        accountItemId: 'acc-1',
        isPaid: false,
        isReviewed: true,
        month: 6 as const,
        year: 2026,
      },
    ],
  };

  it('replaces supplied months and creates missing values for one account', () => {
    const result = replaceMonthlyValuesForAccount(stateWithMonthlyValues, 'acc-1', [
      { amount: 125, month: 6, year: 2026 },
      { amount: 0, month: 7, year: 2026 },
      { amount: 450, month: 9, year: 2026 },
    ]);

    expect(result.monthlyValues).toEqual(
      expect.arrayContaining([
        { accountItemId: 'acc-1', amount: 125, month: 6, year: 2026 },
        { accountItemId: 'acc-1', amount: 0, month: 7, year: 2026 },
        { accountItemId: 'acc-1', amount: 300, month: 8, year: 2026 },
        { accountItemId: 'acc-1', amount: 450, month: 9, year: 2026 },
      ]),
    );
  });

  it('leaves other accounts, unsupplied months, and review marks untouched', () => {
    const result = replaceMonthlyValuesForAccount(stateWithMonthlyValues, 'acc-1', [
      { amount: 125, month: 6, year: 2026 },
    ]);

    expect(result.monthlyValues).toContainEqual({
      accountItemId: 'acc-1',
      amount: 200,
      month: 7,
      year: 2026,
    });
    expect(result.monthlyValues).toContainEqual({
      accountItemId: 'acc-2',
      amount: 50,
      month: 6,
      year: 2026,
    });
    expect(result.paymentStatuses).toBe(stateWithMonthlyValues.paymentStatuses);
  });
});

describe('applyCardPurchase', () => {
  it('adds to existing values, creates missing ones and keeps statuses', () => {
    const paymentStatuses = [
      { accountItemId: 'acc-1', month: 6 as const, year: 2026, isPaid: true },
    ];
    const state = {
      ...baseState,
      paymentStatuses,
      monthlyValues: [
        { accountItemId: 'acc-1', month: 6 as const, year: 2026, amount: 100 },
      ],
    };
    const result = applyCardPurchase(
      state,
      {
        accountItemId: 'acc-1',
        invoice: 'next',
        entries: [
          { month: 6, year: 2026, amount: 50.5 },
          { month: 7, year: 2026, amount: 20 },
        ],
      },
      meta,
    );
    expect(result.monthlyValues).toEqual([
      { accountItemId: 'acc-1', month: 6, year: 2026, amount: 150.5 },
      { accountItemId: 'acc-1', month: 7, year: 2026, amount: 20 },
    ]);
    expect(result.paymentStatuses).toBe(paymentStatuses);
  });

  it('records the purchase and remembers the choice', () => {
    const state = {
      ...baseState,
      accountItems: [
        { id: 'acc-1', categoryId: 'cat-1', name: 'Nubank', dueDay: 1, sortOrder: 0 },
      ],
      settings: {
        ...baseState.settings,
        windowStartMonth: 6 as const,
        windowStartYear: 2026,
      },
    };
    const result = applyCardPurchase(
      state,
      {
        accountItemId: 'acc-1',
        invoice: 'next',
        entries: [
          { month: 7, year: 2026, amount: 0.1 },
          { month: 8, year: 2026, amount: 0.2 },
        ],
      },
      meta,
    );
    expect(result.purchases).toEqual([
      {
        id: 'purchase-1',
        date: '2026-06-15',
        month: 6,
        year: 2026,
        amount: 0.3,
        method: 'card',
        label: 'NU',
        accountItemId: 'acc-1',
        accountName: 'Nubank',
        installments: 2,
        invoiceMonth: 7,
        invoiceYear: 2026,
      },
    ]);
    expect(result.settings.lastPurchaseChoice).toEqual({
      method: 'card',
      accountItemId: 'acc-1',
      invoice: 'next',
      installments: 2,
    });
  });
});

describe('applyExtraIncomePurchase', () => {
  const withBalance = {
    ...baseState,
    settings: { ...baseState.settings, currentMonthExtraBalance: 500 },
  };

  it('subtracts the amount', () => {
    expect(
      applyExtraIncomePurchase(withBalance, 200, meta).settings
        .currentMonthExtraBalance,
    ).toBe(300);
    expect(
      applyExtraIncomePurchase(withBalance, 500, meta).settings
        .currentMonthExtraBalance,
    ).toBe(0);
  });

  it('spends an exact balance built from float sums', () => {
    const floaty = {
      ...baseState,
      settings: { ...baseState.settings, currentMonthExtraBalance: 100.1 + 200.2 },
    };

    expect(
      applyExtraIncomePurchase(floaty, 300.3, meta).settings.currentMonthExtraBalance,
    ).toBe(0);
  });

  it('records an RE purchase keeping the previous card choice', () => {
    const previous = {
      method: 'card' as const,
      accountItemId: 'acc-1',
      invoice: 'next' as const,
      installments: 3,
    };
    const result = applyExtraIncomePurchase(
      {
        ...withBalance,
        settings: { ...withBalance.settings, lastPurchaseChoice: previous },
      },
      200,
      meta,
    );
    expect(result.purchases).toEqual([
      {
        id: 'purchase-1',
        date: '2026-06-15',
        month: withBalance.settings.windowStartMonth,
        year: withBalance.settings.windowStartYear,
        amount: 200,
        method: 'extra',
        label: 'RE',
      },
    ]);
    expect(result.settings.lastPurchaseChoice).toEqual({
      ...previous,
      method: 'extra',
    });
  });

  it('ignores invalid amounts', () => {
    expect(applyExtraIncomePurchase(withBalance, 500.01, meta)).toBe(withBalance);
    expect(applyExtraIncomePurchase(withBalance, 0, meta)).toBe(withBalance);
  });
});
