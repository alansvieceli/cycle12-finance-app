import { fireEvent, render, screen } from '@testing-library/react-native';

import { buildPurchaseRecord } from '../../lib/financeStateFixtures';
import { PurchaseSummaryCard } from './PurchaseSummaryCard';

const current = { year: 2026, month: 12 } as const;

const purchases = [
  buildPurchaseRecord({ id: '1', amount: 2340.45 }),
  buildPurchaseRecord({ id: '2', amount: 480, label: 'IP', accountItemId: 'ip' }),
  buildPurchaseRecord({
    id: '3',
    amount: 300,
    label: 'RE',
    method: 'extra',
    accountItemId: undefined,
  }),
];

function renderCard(
  overrides: Partial<Parameters<typeof PurchaseSummaryCard>[0]> = {},
) {
  const props = {
    purchases,
    current,
    onOpen: jest.fn(),
    valuesHidden: false,
    ...overrides,
  };
  render(<PurchaseSummaryCard {...props} />);
  return props;
}

describe('PurchaseSummaryCard', () => {
  it('shows total, count and one bar per source', () => {
    renderCard();

    expect(screen.getByText('Compras do mês')).toBeTruthy();
    expect(screen.getByText(/R\$\s3\.120,45 · 3 compras/)).toBeTruthy();
    for (const label of ['NU', 'IP', 'RE'])
      expect(screen.getByText(label)).toBeTruthy();
  });

  it('uses the singular for one purchase', () => {
    renderCard({ purchases: [purchases[0]] });

    expect(screen.getByText(/· 1 compra$/)).toBeTruthy();
  });

  it('shows the empty state', () => {
    renderCard({ purchases: [] });

    expect(screen.getByText('Nenhuma compra neste mês.')).toBeTruthy();
    expect(screen.getByText('Detalhes')).toBeTruthy();
  });

  it('masks amounts when hidden', () => {
    renderCard({ valuesHidden: true });

    expect(screen.queryByText(/2\.340,45/)).toBeNull();
    expect(screen.getByText('NU')).toBeTruthy();
  });

  it('opens the view on Detalhes', () => {
    const { onOpen } = renderCard();

    fireEvent.press(screen.getByText('Detalhes'));

    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
