import { fireEvent, render, screen } from '@testing-library/react-native';

import { buildPurchaseRecord } from '../../lib/financeStateFixtures';
import { PurchaseHistoryView } from './PurchaseHistoryView';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

const current = { year: 2026, month: 12 } as const;

const purchases = [
  buildPurchaseRecord({ id: '1', amount: 2340.45 }),
  buildPurchaseRecord({
    id: '2',
    date: '2026-12-02',
    amount: 300,
    label: 'RE',
    method: 'extra',
    accountItemId: undefined,
    installments: undefined,
    invoiceMonth: undefined,
    invoiceYear: undefined,
  }),
  buildPurchaseRecord({
    id: '3',
    date: '2026-11-10',
    month: 11,
    amount: 1000,
    label: 'NU',
  }),
  buildPurchaseRecord({
    id: '4',
    date: '2026-11-12',
    month: 11,
    amount: 870,
    label: 'IP',
    accountItemId: 'ip',
    installments: 1,
    invoiceMonth: 12,
    invoiceYear: 2026,
  }),
  buildPurchaseRecord({
    id: '5',
    date: '2026-11-13',
    month: 11,
    amount: 50,
    label: 'RE',
    method: 'extra',
    accountItemId: undefined,
    installments: undefined,
    invoiceMonth: undefined,
    invoiceYear: undefined,
  }),
];

function renderView(
  overrides: Partial<Parameters<typeof PurchaseHistoryView>[0]> = {},
) {
  const props = {
    purchases,
    current,
    onClose: jest.fn(),
    valuesHidden: false,
    ...overrides,
  };
  render(<PurchaseHistoryView {...props} />);
  return props;
}

describe('PurchaseHistoryView', () => {
  it('lists current month rows', () => {
    renderView();

    expect(screen.getByText('Compras')).toBeTruthy();
    expect(screen.getByText('04/12')).toBeTruthy();
    expect(screen.getByText('3x · Fatura Jan/2027')).toBeTruthy();
    expect(screen.getByText('02/12')).toBeTruthy();
    expect(screen.getAllByText(/Fatura/)).toHaveLength(1);
  });

  it('shows share percentages', () => {
    renderView();

    expect(screen.getByText('89%')).toBeTruthy();
    expect(screen.getByText('11%')).toBeTruthy();
  });

  it('expands and collapses past months', () => {
    renderView();

    expect(screen.getByText('Meses anteriores')).toBeTruthy();
    expect(screen.getByText('NU · IP · RE')).toBeTruthy();
    expect(screen.queryByText('10/11')).toBeNull();

    fireEvent.press(screen.getByText('Nov/2026'));
    expect(screen.getByText('10/11')).toBeTruthy();

    fireEvent.press(screen.getByText('Nov/2026'));
    expect(screen.queryByText('10/11')).toBeNull();
  });

  it('exposes expanded state on the past month row', () => {
    renderView();

    const row = () => screen.getByRole('button', { name: /Nov\/2026/ });
    expect(row().props.accessibilityState).toEqual({ expanded: false });

    fireEvent.press(row());
    expect(row().props.accessibilityState).toEqual({ expanded: true });
  });

  it('hides past months section without past records', () => {
    renderView({ purchases: [purchases[0]] });

    expect(screen.queryByText('Meses anteriores')).toBeNull();
  });

  it('shows the empty current month', () => {
    renderView({ purchases: [purchases[2]] });

    expect(screen.getByText('Nenhuma compra neste mês.')).toBeTruthy();
  });

  it('masks amounts when hidden', () => {
    renderView({ valuesHidden: true });

    expect(screen.queryByText(/2\.340,45/)).toBeNull();
  });

  it('closes on back', () => {
    const { onClose } = renderView();

    fireEvent.press(screen.getByLabelText('Voltar'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
