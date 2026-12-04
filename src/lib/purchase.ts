import type {
  AccountItem,
  FinanceSettings,
  FinanceState,
  MonthNumber,
  PurchaseInvoice,
  PurchaseMethod,
  PurchaseRecord,
} from '../types/finance';
import { isAccountItemPaid } from './financeCalculations';
import { maskCurrency } from './formatters';
import { buildInstallmentMonths } from './installmentMonths';

export type PurchaseEntry = { month: MonthNumber; year: number; amount: number };

export function splitPurchaseAmount(total: number, installments: number): number[] {
  const count = Math.max(1, Math.floor(installments));
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / count);

  return Array.from(
    { length: count },
    (_, index) => (index === 0 ? base + (cents % count) : base) / 100,
  );
}

export function getInvoiceMonth(
  settings: FinanceSettings,
  invoice: PurchaseInvoice,
): { month: MonthNumber; year: number } {
  const date = new Date(
    settings.windowStartYear,
    settings.windowStartMonth - 1 + (invoice === 'next' ? 1 : 0),
    1,
  );

  return { month: (date.getMonth() + 1) as MonthNumber, year: date.getFullYear() };
}

export function isCurrentInvoiceAvailable(
  state: FinanceState,
  accountItemId: string,
): boolean {
  return !isAccountItemPaid(
    state.paymentStatuses,
    accountItemId,
    getInvoiceMonth(state.settings, 'current'),
  );
}

export function getMaxPurchaseInstallments(invoice: PurchaseInvoice): number {
  return invoice === 'current' ? 12 : 11;
}

export function buildCardPurchaseEntries(
  settings: FinanceSettings,
  invoice: PurchaseInvoice,
  total: number,
  installments: number,
): PurchaseEntry[] {
  const start = getInvoiceMonth(settings, invoice);
  const amounts = splitPurchaseAmount(total, installments);

  return buildInstallmentMonths(
    start.year,
    start.month,
    amounts.length,
    settings.windowStartYear,
    settings.windowStartMonth,
  ).map((target, index) => ({ ...target, amount: amounts[index] }));
}

export function formatInstallmentPreview(amounts: number[], hidden: boolean): string {
  const groups: { amount: number; count: number }[] = [];

  for (const amount of amounts) {
    const last = groups[groups.length - 1];
    if (last?.amount === amount) last.count += 1;
    else groups.push({ amount, count: 1 });
  }

  return groups
    .map(({ amount, count }) => `${count}x de ${maskCurrency(amount, hidden)}`)
    .join(' + ');
}

export function exceedsExtraBalance(amount: number, balance: number): boolean {
  return Math.round(amount * 100) > Math.round(balance * 100);
}

export function subtractExtraBalance(balance: number, amount: number): number {
  return (Math.round(balance * 100) - Math.round(amount * 100)) / 100;
}

export type CardPurchaseInput = {
  accountItemId: string;
  entries: PurchaseEntry[];
  invoice: PurchaseInvoice;
};

export type PurchaseMeta = { id: string; date: string };

export function getPurchaseLabel(method: PurchaseMethod, accountName = ''): string {
  if (method === 'extra') return 'RE';

  const words = accountName.trim().split(/\s+/).filter(Boolean);
  const letters =
    words.length > 1
      ? words.slice(0, 3).map((word) => word[0])
      : [(words[0] ?? '?').slice(0, 2)];

  return letters.join('').toLocaleUpperCase('pt-BR');
}

export function toLocalDateKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function sumPurchases(records: PurchaseRecord[]): number {
  return (
    records.reduce((cents, record) => cents + Math.round(record.amount * 100), 0) / 100
  );
}

export type PurchaseSourceTotal = {
  key: string;
  label: string;
  total: number;
  share: number;
};

export function summarizePurchasesBySource(
  records: PurchaseRecord[],
): PurchaseSourceTotal[] {
  const sources = new Map<string, { label: string; cents: number }>();
  for (const record of records) {
    const key =
      record.method === 'extra' ? 'extra' : (record.accountItemId ?? record.label);
    const source = sources.get(key) ?? { label: record.label, cents: 0 };
    source.cents += Math.round(record.amount * 100);
    sources.set(key, source);
  }

  const totalCents = [...sources.values()].reduce((sum, { cents }) => sum + cents, 0);

  return [...sources]
    .map(([key, { label, cents }]) => ({
      key,
      label,
      total: cents / 100,
      share: totalCents > 0 ? cents / totalCents : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

/** Newest first: `date` desc, later array index first on the same date. */
export function getMonthPurchases(
  records: PurchaseRecord[],
  year: number,
  month: MonthNumber,
): PurchaseRecord[] {
  return records
    .map((record, index) => ({ record, index }))
    .filter(({ record }) => record.year === year && record.month === month)
    .sort((a, b) => b.record.date.localeCompare(a.record.date) || b.index - a.index)
    .map(({ record }) => record);
}

export type PastPurchaseMonth = {
  year: number;
  month: MonthNumber;
  records: PurchaseRecord[];
  total: number;
  labels: string[];
};

export function groupPastPurchaseMonths(
  records: PurchaseRecord[],
  current: { year: number; month: MonthNumber },
): PastPurchaseMonth[] {
  const currentIndex = current.year * 12 + current.month;
  const months = new Map<number, { year: number; month: MonthNumber }>();
  for (const { year, month } of records) {
    if (year * 12 + month < currentIndex)
      months.set(year * 12 + month, { year, month });
  }

  return [...months]
    .sort(([a], [b]) => b - a)
    .map(([, { year, month }]) => {
      const monthRecords = getMonthPurchases(records, year, month);

      return {
        year,
        month,
        records: monthRecords,
        total: sumPurchases(monthRecords),
        labels: summarizePurchasesBySource(monthRecords).map((source) => source.label),
      };
    });
}

export type ResolvedPurchaseChoice = {
  method: PurchaseMethod;
  accountItemId: string;
  invoice: PurchaseInvoice;
  installments: number;
};

/** `cards` are the credit-card accounts, already sorted. */
export function resolveInitialPurchaseChoice(
  state: FinanceState,
  cards: AccountItem[],
): ResolvedPurchaseChoice {
  const saved = state.settings.lastPurchaseChoice;
  const card = cards.find((item) => item.id === saved?.accountItemId) ?? cards[0];
  const accountItemId = card?.id ?? '';
  const invoice: PurchaseInvoice =
    saved?.invoice === 'next' ||
    !accountItemId ||
    !isCurrentInvoiceAvailable(state, accountItemId)
      ? 'next'
      : 'current';
  const installments = Math.min(
    Math.max(1, saved?.installments ?? 1),
    getMaxPurchaseInstallments(invoice),
  );
  const method = saved?.method === 'extra' || !card ? 'extra' : 'card';

  return { method, accountItemId, invoice, installments };
}
