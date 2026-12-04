import {
  emptyFinanceState,
  type FinanceSettings,
  type FinanceState,
  type PurchaseRecord,
} from '../types/finance';
import { currencyFormatter } from './formatters';
import {
  buildCardPurchaseEntries,
  exceedsExtraBalance,
  formatInstallmentPreview,
  getInvoiceMonth,
  getMaxPurchaseInstallments,
  getMonthPurchases,
  getPurchaseLabel,
  groupPastPurchaseMonths,
  isCurrentInvoiceAvailable,
  resolveInitialPurchaseChoice,
  splitPurchaseAmount,
  subtractExtraBalance,
  summarizePurchasesBySource,
  sumPurchases,
  toLocalDateKey,
} from './purchase';

const settingsDec2026 = {
  ...emptyFinanceState.settings,
  windowStartMonth: 12 as const,
  windowStartYear: 2026,
};
const settingsNov2026 = {
  ...emptyFinanceState.settings,
  windowStartMonth: 11 as const,
  windowStartYear: 2026,
};
const fmt = (value: number) => currencyFormatter.format(value);

describe('splitPurchaseAmount', () => {
  it('splits evenly', () => {
    expect(splitPurchaseAmount(2340.45, 3)).toEqual([780.15, 780.15, 780.15]);
  });

  it('puts the remainder on the first installment', () => {
    expect(splitPurchaseAmount(100, 3)).toEqual([33.34, 33.33, 33.33]);
    expect(splitPurchaseAmount(0.01, 3)).toEqual([0.01, 0, 0]);
  });

  it('always sums to the total', () => {
    for (const total of [0.29, 19.99, 2340.45, 1000.01]) {
      for (let n = 1; n <= 12; n++) {
        const sum = splitPurchaseAmount(total, n).reduce((a, b) => a + b, 0);
        expect(Math.round(sum * 100)).toBe(Math.round(total * 100));
      }
    }
  });
});

describe('invoice helpers', () => {
  it('computes invoice months', () => {
    expect(getInvoiceMonth(settingsDec2026, 'current')).toEqual({
      month: 12,
      year: 2026,
    });
    expect(getInvoiceMonth(settingsDec2026, 'next')).toEqual({ month: 1, year: 2027 });
  });

  it('checks current invoice availability', () => {
    const state = {
      ...emptyFinanceState,
      settings: settingsDec2026,
      paymentStatuses: [
        { accountItemId: 'a', month: 12 as const, year: 2026, isPaid: true },
      ],
    };
    expect(isCurrentInvoiceAvailable(state, 'a')).toBe(false);
    expect(isCurrentInvoiceAvailable(state, 'b')).toBe(true);
  });

  it('limits installments', () => {
    expect(getMaxPurchaseInstallments('current')).toBe(12);
    expect(getMaxPurchaseInstallments('next')).toBe(11);
  });

  it('builds entries starting at the chosen invoice', () => {
    expect(buildCardPurchaseEntries(settingsNov2026, 'next', 100, 3)).toEqual([
      { month: 12, year: 2026, amount: 33.34 },
      { month: 1, year: 2027, amount: 33.33 },
      { month: 2, year: 2027, amount: 33.33 },
    ]);
  });
});

describe('formatInstallmentPreview', () => {
  it('formats even and uneven installments', () => {
    expect(formatInstallmentPreview([780.15, 780.15, 780.15], false)).toBe(
      `3x de ${fmt(780.15)}`,
    );
    expect(formatInstallmentPreview([33.34, 33.33, 33.33], false)).toBe(
      `1x de ${fmt(33.34)} + 2x de ${fmt(33.33)}`,
    );
  });

  it('masks values when hidden', () => {
    expect(formatInstallmentPreview([780.15, 780.15, 780.15], true)).toBe(
      '3x de R$ ••••',
    );
    expect(formatInstallmentPreview([33.34, 33.33, 33.33], true)).toBe(
      '1x de R$ •••• + 2x de R$ ••••',
    );
  });
});

describe('extra balance in cents', () => {
  it('does not block an exact balance affected by float sums', () => {
    expect(100.1 + 200.2).not.toBe(300.3);
    expect(exceedsExtraBalance(300.3, 100.1 + 200.2)).toBe(false);
    expect(exceedsExtraBalance(300.31, 100.1 + 200.2)).toBe(true);
  });

  it('subtracts without float residue', () => {
    expect(subtractExtraBalance(100.1 + 200.2, 300.3)).toBe(0);
    expect(subtractExtraBalance(500, 200.05)).toBe(299.95);
  });
});

const record = (over: Partial<PurchaseRecord>): PurchaseRecord => ({
  id: 'p',
  date: '2026-12-01',
  month: 12,
  year: 2026,
  amount: 100,
  method: 'card',
  label: 'NU',
  accountItemId: 'nu',
  ...over,
});

describe('getPurchaseLabel', () => {
  it.each([
    ['Nubank', 'NU'],
    ['Itaú Personnalité', 'IP'],
    ['Banco do Brasil Ourocard', 'BDB'],
    ['  inter  ', 'IN'],
    ['nu', 'NU'],
    ['C', 'C'],
  ])('labels %s as %s', (name, label) => {
    expect(getPurchaseLabel('card', name)).toBe(label);
  });

  it('labels extra income as RE', () => {
    expect(getPurchaseLabel('extra')).toBe('RE');
  });
});

describe('toLocalDateKey', () => {
  it('uses the local date', () => {
    expect(toLocalDateKey(new Date(2026, 11, 31, 23, 30))).toBe('2026-12-31');
  });
});

describe('purchase summaries', () => {
  it('sums in cents', () => {
    expect(sumPurchases([record({ amount: 0.1 }), record({ amount: 0.2 })])).toBe(0.3);
  });

  it('summarizes by source with shares, sorted desc', () => {
    const result = summarizePurchasesBySource([
      record({ amount: 100, method: 'extra', label: 'RE', accountItemId: undefined }),
      record({ amount: 300 }),
    ]);
    expect(result).toEqual([
      { key: 'nu', label: 'NU', total: 300, share: 0.75 },
      { key: 'extra', label: 'RE', total: 100, share: 0.25 },
    ]);
  });

  it('keeps cards with the same label separate and sums in cents', () => {
    const same = summarizePurchasesBySource([
      record({ accountItemId: 'a', amount: 0.1 }),
      record({ accountItemId: 'a', amount: 0.2 }),
      record({ accountItemId: 'b' }),
    ]);
    expect(same.map((item) => item.key)).toEqual(['b', 'a']);
    expect(same[1].total).toBe(0.3);
  });
});

describe('getMonthPurchases / groupPastPurchaseMonths', () => {
  const records = [
    record({ id: 'a', date: '2026-12-02' }),
    record({ id: 'b', date: '2026-12-05' }),
    record({ id: 'c', date: '2026-12-02' }),
    record({ id: 'd', date: '2026-11-10', month: 11, amount: 50 }),
    record({
      id: 'e',
      date: '2026-11-11',
      month: 11,
      amount: 500,
      method: 'extra',
      label: 'RE',
      accountItemId: undefined,
    }),
    record({ id: 'f', date: '2027-01-01', month: 1, year: 2027 }),
  ];

  it('filters by month, newest first, later index first on ties', () => {
    expect(getMonthPurchases(records, 2026, 12).map((r) => r.id)).toEqual([
      'b',
      'c',
      'a',
    ]);
  });

  it('groups only past months, newest first, labels by total desc', () => {
    const groups = groupPastPurchaseMonths(records, { year: 2026, month: 12 });
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ year: 2026, month: 11, total: 550 });
    expect(groups[0].records.map((r) => r.id)).toEqual(['e', 'd']);
    expect(groups[0].labels).toEqual(['RE', 'NU']);
  });
});

describe('resolveInitialPurchaseChoice', () => {
  const category = {
    id: 'cc',
    name: 'Cartões',
    sortOrder: 0,
    isCreditCard: true,
  } as never;
  const items = ['a', 'b'].map((id, i) => ({
    id,
    categoryId: 'cc',
    name: id,
    dueDay: 1,
    sortOrder: i,
  }));
  const stateWith = (
    lastPurchaseChoice?: FinanceSettings['lastPurchaseChoice'],
    extra: Partial<FinanceState> = {},
  ): FinanceState => ({
    ...emptyFinanceState,
    categories: [category],
    accountItems: items,
    settings: { ...settingsDec2026, lastPurchaseChoice },
    ...extra,
  });

  it('uses spec 052 defaults without a saved choice', () => {
    expect(resolveInitialPurchaseChoice(stateWith(), items)).toEqual({
      method: 'card',
      accountItemId: 'a',
      invoice: 'current',
      installments: 1,
    });
    expect(resolveInitialPurchaseChoice(stateWith(), [])).toEqual({
      method: 'extra',
      accountItemId: '',
      invoice: 'next',
      installments: 1,
    });
  });

  it('returns a valid saved choice as is', () => {
    const saved = {
      method: 'card' as const,
      accountItemId: 'b',
      invoice: 'next' as const,
      installments: 3,
    };
    expect(resolveInitialPurchaseChoice(stateWith(saved), items)).toEqual(saved);
  });

  it('falls back to the first card when the saved card is not a card', () => {
    const saved = {
      method: 'card' as const,
      accountItemId: 'zzz',
      invoice: 'next' as const,
    };
    expect(resolveInitialPurchaseChoice(stateWith(saved), items).accountItemId).toBe(
      'a',
    );
    const notCard = { method: 'card' as const, accountItemId: 'b' };
    expect(
      resolveInitialPurchaseChoice(stateWith(notCard), [items[0]]).accountItemId,
    ).toBe('a');
  });

  it('moves to next when the saved current invoice is paid', () => {
    const paid = [{ accountItemId: 'b', month: 12 as const, year: 2026, isPaid: true }];
    const saved = {
      method: 'card' as const,
      accountItemId: 'b',
      invoice: 'current' as const,
    };
    expect(
      resolveInitialPurchaseChoice(stateWith(saved, { paymentStatuses: paid }), items)
        .invoice,
    ).toBe('next');
  });

  it('clamps installments to the invoice maximum', () => {
    const saved = {
      method: 'card' as const,
      accountItemId: 'a',
      invoice: 'next' as const,
      installments: 12,
    };
    expect(resolveInitialPurchaseChoice(stateWith(saved), items).installments).toBe(11);
  });

  it('falls back to extra when saved card but no cards exist', () => {
    const saved = { method: 'card' as const, accountItemId: 'a' };
    expect(resolveInitialPurchaseChoice(stateWith(saved), []).method).toBe('extra');
  });

  it('keeps saved card fields when method is extra', () => {
    const saved = {
      method: 'extra' as const,
      accountItemId: 'b',
      invoice: 'next' as const,
      installments: 4,
    };
    expect(resolveInitialPurchaseChoice(stateWith(saved), items)).toEqual({
      method: 'extra',
      accountItemId: 'b',
      invoice: 'next',
      installments: 4,
    });
  });
});
