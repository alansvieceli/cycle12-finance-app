import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Category } from '../../types/finance';
import { CategoryEditor } from './CategoryEditor';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

const warning =
  'Parcelas de compras podem ser copiadas para meses futuros. Use propagação Zerado para cartões.';

function card(overrides: Partial<Category> = {}): Category {
  return {
    id: 'cat-card',
    isCreditCard: true,
    name: 'Cartão Roxo',
    propagation: 'fixed',
    sortOrder: 1,
    ...overrides,
  };
}

function renderEditor(
  categories: Category[],
  overrides: Partial<Parameters<typeof CategoryEditor>[0]> = {},
) {
  const props = {
    categories,
    newCategoryColor: '',
    newCategoryInstallmentEndDate: '',
    newCategoryIsCreditCard: false,
    newCategoryName: '',
    newCategoryPropagation: 'zero',
    newCategorySortOrder: '',
    onChangeCategoryColor: jest.fn(),
    onChangeCategoryCreditCard: jest.fn(),
    onChangeCategoryInstallmentEndDate: jest.fn(),
    onChangeCategoryName: jest.fn(),
    onChangeCategoryPropagation: jest.fn(),
    onChangeCategorySortOrder: jest.fn(),
    onChangeNewCategoryColor: jest.fn(),
    onChangeNewCategoryInstallmentEndDate: jest.fn(),
    onChangeNewCategoryIsCreditCard: jest.fn(),
    onChangeNewCategoryName: jest.fn(),
    onChangeNewCategoryPropagation: jest.fn(),
    onChangeNewCategorySortOrder: jest.fn(),
    onCreateCategory: jest.fn(),
    onDeleteCategory: jest.fn(),
    ...overrides,
  };
  render(<CategoryEditor {...props} />);
  return props;
}

describe('CategoryEditor credit card', () => {
  it('shows the propagation warning for a non-zero credit card category', () => {
    renderEditor([card()]);
    fireEvent.press(screen.getByText('Cartão Roxo'));

    expect(screen.getByText(warning)).toBeTruthy();
  });

  it('hides the warning when propagation is zero', () => {
    renderEditor([card({ propagation: 'zero' })]);
    fireEvent.press(screen.getByText('Cartão Roxo'));

    expect(screen.queryByText(warning)).toBeNull();
  });

  it('toggling the switch reports the new value', () => {
    const props = renderEditor([card({ isCreditCard: undefined })]);
    fireEvent.press(screen.getByText('Cartão Roxo'));
    fireEvent(screen.getByLabelText('Cartão de crédito'), 'valueChange', true);

    expect(props.onChangeCategoryCreditCard).toHaveBeenCalledWith('cat-card', true);
  });

  it('create form shows the warning for a non-zero new card', () => {
    renderEditor([], {
      newCategoryIsCreditCard: true,
      newCategoryPropagation: 'fixed',
    });

    expect(screen.getByText(warning)).toBeTruthy();
  });
});
