import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { currencyFormatter } from '../../lib/formatters';
import { emptyFinanceState, type FinanceState } from '../../types/finance';
import { QuickPurchaseModal } from './QuickPurchaseModal';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

const financeState: FinanceState = {
  ...emptyFinanceState,
  settings: {
    ...emptyFinanceState.settings,
    currentMonthExtraBalance: 500,
    windowStartMonth: 11,
    windowStartYear: 2026,
  },
  categories: [
    {
      id: 'cards',
      isCreditCard: true,
      name: 'Cartões',
      propagation: 'zero',
      sortOrder: 0,
    },
    { id: 'fixed', name: 'Fixos', propagation: 'fixed', sortOrder: 1 },
  ],
  accountItems: [
    { categoryId: 'cards', dueDay: 5, id: 'nubank', name: 'Nubank', sortOrder: 0 },
    { categoryId: 'fixed', dueDay: 10, id: 'rent', name: 'Aluguel', sortOrder: 1 },
  ],
};

function renderModal(
  overrides: Partial<Parameters<typeof QuickPurchaseModal>[0]> = {},
) {
  const props = {
    financeState,
    onAddCardPurchase: jest.fn(),
    onAddExtraIncomePurchase: jest.fn(),
    onClose: jest.fn(),
    valuesHidden: false,
    visible: true,
    ...overrides,
  };

  render(<QuickPurchaseModal {...props} />);

  return props;
}

function chip(name: string | RegExp) {
  return screen.getByRole('button', { name });
}

function typeAmount(digits: string) {
  fireEvent.changeText(screen.getByPlaceholderText('0,00'), digits);
}

function selectInstallments(label: string) {
  fireEvent.press(screen.getByText('Parcelas'));
  fireEvent.press(screen.getByText(label));
}

describe('QuickPurchaseModal', () => {
  it('lists only accounts from credit card categories', () => {
    renderModal();

    fireEvent.press(screen.getByText('Cartão'));

    expect(screen.getAllByText('Nubank').length).toBeGreaterThan(0);
    expect(screen.queryByText('Aluguel')).toBeNull();
  });

  it('confirms a card purchase split across installments', () => {
    const { onAddCardPurchase, onClose } = renderModal();

    typeAmount('10000');
    fireEvent.press(screen.getByText(/^Próxima/));
    selectInstallments('3x');

    expect(
      screen.getByText(
        `1x de ${currencyFormatter.format(33.34)} + 2x de ${currencyFormatter.format(33.33)}`,
      ),
    ).toBeOnTheScreen();

    fireEvent.press(screen.getByText('Lançar compra'));

    expect(onAddCardPurchase).toHaveBeenCalledWith({
      accountItemId: 'nubank',
      invoice: 'next',
      entries: [
        { amount: 33.34, month: 12, year: 2026 },
        { amount: 33.33, month: 1, year: 2027 },
        { amount: 33.33, month: 2, year: 2027 },
      ],
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('hides Atual when the current invoice is paid', () => {
    renderModal({
      financeState: {
        ...financeState,
        paymentStatuses: [
          { accountItemId: 'nubank', isPaid: true, month: 11, year: 2026 },
        ],
      },
    });

    expect(screen.queryByText(/^Atual/)).toBeNull();
    expect(chip(/^Próxima/)).toBeSelected();
  });

  it('clamps installments when the invoice changes to next', () => {
    renderModal();

    expect(chip(/^Atual/)).toBeSelected();
    selectInstallments('12x');
    fireEvent.press(screen.getByText(/^Próxima/));

    expect(screen.getByText('11x')).toBeOnTheScreen();
    expect(screen.queryByText('12x')).toBeNull();
  });

  it('blocks a renda extra purchase above the balance', () => {
    const { onAddExtraIncomePurchase, onClose } = renderModal();

    fireEvent.press(screen.getByText('Renda extra'));
    typeAmount('60000');

    expect(screen.getByText('Valor maior que a renda extra do mês.')).toBeOnTheScreen();
    expect(screen.queryByText('Parcelas')).toBeNull();
    fireEvent.press(screen.getByText('Lançar compra'));
    expect(onAddExtraIncomePurchase).not.toHaveBeenCalled();

    typeAmount('50000');
    expect(screen.queryByText('Valor maior que a renda extra do mês.')).toBeNull();
    fireEvent.press(screen.getByText('Lançar compra'));

    expect(onAddExtraIncomePurchase).toHaveBeenCalledWith(500);
    expect(onClose).toHaveBeenCalled();
  });

  it('does not block an amount equal to a float-summed balance', () => {
    const { onAddExtraIncomePurchase } = renderModal({
      financeState: {
        ...financeState,
        settings: { ...financeState.settings, currentMonthExtraBalance: 100.1 + 200.2 },
      },
    });

    fireEvent.press(screen.getByText('Renda extra'));
    typeAmount('30030');

    expect(screen.queryByText('Valor maior que a renda extra do mês.')).toBeNull();
    fireEvent.press(screen.getByText('Lançar compra'));
    expect(onAddExtraIncomePurchase).toHaveBeenCalledWith(300.3);
  });

  it('moves to Próxima and clamps installments when switching to a paid-invoice card', () => {
    renderModal({
      financeState: {
        ...financeState,
        accountItems: [
          ...financeState.accountItems,
          { categoryId: 'cards', dueDay: 8, id: 'inter', name: 'Inter', sortOrder: 2 },
        ],
        paymentStatuses: [
          { accountItemId: 'inter', isPaid: true, month: 11, year: 2026 },
        ],
      },
    });

    expect(chip(/^Atual/)).toBeSelected();
    selectInstallments('12x');
    fireEvent.press(screen.getByText('Nubank'));
    fireEvent.press(screen.getByText('Inter'));

    expect(screen.queryByText(/^Atual/)).toBeNull();
    expect(chip(/^Próxima/)).toBeSelected();
    expect(screen.getByText('11x')).toBeOnTheScreen();
    expect(screen.queryByText('12x')).toBeNull();
  });

  it('disables the card option without card categories', () => {
    renderModal({
      financeState: {
        ...financeState,
        categories: financeState.categories.map(({ isCreditCard: _, ...rest }) => rest),
      },
    });

    expect(
      screen.getByText(
        'Marque uma categoria como cartão de crédito para lançar compras no cartão.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cartão de crédito' })).toBeDisabled();
    expect(chip('Renda extra')).toBeSelected();
    expect(screen.queryByText('Cartão')).toBeNull();
  });

  it('masks the preview when values are hidden', () => {
    renderModal({ valuesHidden: true });

    typeAmount('10000');
    selectInstallments('3x');

    expect(screen.getByText('1x de R$ •••• + 2x de R$ ••••')).toBeOnTheScreen();
  });

  describe('last choice', () => {
    const twoCards: FinanceState = {
      ...financeState,
      accountItems: [
        ...financeState.accountItems,
        { categoryId: 'cards', dueDay: 8, id: 'inter', name: 'Inter', sortOrder: 2 },
      ],
    };

    it('opens with the saved choice', () => {
      renderModal({
        financeState: {
          ...twoCards,
          settings: {
            ...twoCards.settings,
            lastPurchaseChoice: {
              accountItemId: 'inter',
              installments: 3,
              invoice: 'next',
              method: 'card',
            },
          },
        },
      });

      expect(screen.getByText('Inter')).toBeOnTheScreen();
      expect(chip(/^Próxima/)).toBeSelected();
      expect(screen.getByText('3x')).toBeOnTheScreen();
      expect(screen.getByPlaceholderText('0,00')).toBeOnTheScreen();
      expect(screen.queryByText('Nubank')).toBeNull();
    });

    it('falls back when the saved card is gone', () => {
      renderModal({
        financeState: {
          ...twoCards,
          settings: {
            ...twoCards.settings,
            lastPurchaseChoice: {
              accountItemId: 'deleted',
              invoice: 'next',
              method: 'card',
            },
          },
        },
      });

      expect(screen.getByText('Nubank')).toBeOnTheScreen();
    });

    it('confirms with the chosen invoice', () => {
      const { onAddCardPurchase } = renderModal({
        financeState: {
          ...twoCards,
          settings: {
            ...twoCards.settings,
            lastPurchaseChoice: {
              accountItemId: 'inter',
              invoice: 'next',
              method: 'card',
            },
          },
        },
      });

      typeAmount('1000');
      fireEvent.press(screen.getByText('Lançar compra'));

      expect(onAddCardPurchase).toHaveBeenCalledWith({
        accountItemId: 'inter',
        entries: [{ amount: 10, month: 12, year: 2026 }],
        invoice: 'next',
      });
    });
  });

  it('gives cancel and confirm the same width', () => {
    renderModal();

    for (const label of ['Cancelar', 'Lançar compra']) {
      const pressable = screen.getByText(label).parent?.parent;
      expect(StyleSheet.flatten(pressable?.props.style)).toMatchObject({
        flexBasis: 0,
        flexGrow: 1,
      });
    }
  });
});
