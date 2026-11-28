import { emptyFinanceState } from '../types/finance';
import { currencyFormatter } from './formatters';
import {
  buildCardPurchaseEntries,
  exceedsExtraBalance,
  formatInstallmentPreview,
  getInvoiceMonth,
  getMaxPurchaseInstallments,
  isCurrentInvoiceAvailable,
  splitPurchaseAmount,
  subtractExtraBalance,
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
