import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getCategoryColor } from '../../lib/categoryColors';
import { getCategoryName } from '../../lib/financeCalculations';
import { formatMonthLabel } from '../../lib/formatters';
import {
  buildCardPurchaseEntries,
  type CardPurchaseInput,
  exceedsExtraBalance,
  formatInstallmentPreview,
  getInvoiceMonth,
  getMaxPurchaseInstallments,
  isCurrentInvoiceAvailable,
  resolveInitialPurchaseChoice,
  splitPurchaseAmount,
} from '../../lib/purchase';
import { sortAccountItems } from '../../lib/sorting';
import { colors } from '../../theme/colors';
import { choiceChipStyles, modalFormStyles } from '../../theme/sharedStyles';
import { typography } from '../../theme/typography';
import type { FinanceState, PurchaseInvoice } from '../../types/finance';
import { AmountField } from '../common/AmountField';
import { ModalShell } from '../common/ModalShell';
import { SelectField } from '../common/SelectField';

type QuickPurchaseModalProps = {
  financeState: FinanceState;
  onAddCardPurchase: (purchase: CardPurchaseInput) => void;
  onAddExtraIncomePurchase: (amount: number) => void;
  onClose: () => void;
  valuesHidden: boolean;
  visible: boolean;
};

type PaymentMethod = 'card' | 'extra';

type Choice<T extends string> = {
  disabled?: boolean;
  id: T;
  label: string;
};

function ChoiceChips<T extends string>({
  choices,
  onChange,
  value,
}: {
  choices: Choice<T>[];
  onChange: (id: T) => void;
  value: T;
}) {
  return (
    <View style={choiceChipStyles.row}>
      {choices.map((choice) => {
        const isActive = choice.id === value;

        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: choice.disabled, selected: isActive }}
            disabled={choice.disabled}
            key={choice.id}
            onPress={() => onChange(choice.id)}
            style={[
              choiceChipStyles.chip,
              isActive ? choiceChipStyles.chipActive : null,
            ]}
          >
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[
                choiceChipStyles.chipText,
                isActive ? choiceChipStyles.chipTextActive : null,
                choice.disabled ? styles.chipTextDisabled : null,
              ]}
            >
              {choice.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Body of the `Nova compra` modal; mount it with a new `key` per opening to reset it. */
export function QuickPurchaseModal({
  financeState,
  onAddCardPurchase,
  onAddExtraIncomePurchase,
  onClose,
  valuesHidden,
  visible,
}: QuickPurchaseModalProps) {
  const { categories, settings } = financeState;
  const cards = sortAccountItems(financeState.accountItems, categories).filter(
    (accountItem) =>
      categories.find((category) => category.id === accountItem.categoryId)
        ?.isCreditCard === true,
  );
  const initial = resolveInitialPurchaseChoice(financeState, cards);

  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<PaymentMethod>(initial.method);
  const [accountItemId, setAccountItemId] = useState(initial.accountItemId);
  const [invoice, setInvoice] = useState<PurchaseInvoice>(initial.invoice);
  const [installments, setInstallments] = useState(initial.installments);

  const isCurrentAvailable =
    accountItemId !== '' && isCurrentInvoiceAvailable(financeState, accountItemId);
  const exceedsExtra =
    method === 'extra' &&
    exceedsExtraBalance(amount, settings.currentMonthExtraBalance);
  const canConfirm = amount > 0 && !exceedsExtra;

  function selectInvoice(next: PurchaseInvoice) {
    setInvoice(next);
    setInstallments((count) => Math.min(count, getMaxPurchaseInstallments(next)));
  }

  function selectCard(id: string) {
    setAccountItemId(id);
    if (invoice === 'current' && !isCurrentInvoiceAvailable(financeState, id)) {
      selectInvoice('next');
    }
  }

  function confirm() {
    if (!canConfirm) return;

    if (method === 'card') {
      onAddCardPurchase({
        accountItemId,
        entries: buildCardPurchaseEntries(settings, invoice, amount, installments),
        invoice,
      });
    } else {
      onAddExtraIncomePurchase(amount);
    }
    onClose();
  }

  function invoiceLabel(prefix: string, which: PurchaseInvoice) {
    const { month, year } = getInvoiceMonth(settings, which);
    return `${prefix} · ${formatMonthLabel(year, month)}`;
  }

  const invoiceChoices: Choice<PurchaseInvoice>[] = [
    ...(isCurrentAvailable
      ? [{ id: 'current' as const, label: invoiceLabel('Atual', 'current') }]
      : []),
    { id: 'next', label: invoiceLabel('Próxima', 'next') },
  ];

  return (
    <ModalShell
      closeOnOverlayPress
      onRequestClose={onClose}
      title="Nova compra"
      visible={visible}
    >
      <AmountField onChangeValue={setAmount} value={amount} />

      <View>
        <Text style={styles.fieldLabel}>Pagar com</Text>
        <ChoiceChips
          choices={[
            { disabled: cards.length === 0, id: 'card', label: 'Cartão de crédito' },
            { id: 'extra', label: 'Renda extra' },
          ]}
          onChange={setMethod}
          value={method}
        />
      </View>
      {cards.length === 0 ? (
        <Text style={styles.hint}>
          Marque uma categoria como cartão de crédito para lançar compras no cartão.
        </Text>
      ) : null}

      {method === 'card' ? (
        <>
          <SelectField
            fieldLabel="Cartão"
            onChange={selectCard}
            options={cards.map((accountItem) => ({
              id: accountItem.id,
              label: accountItem.name,
              sublabel: getCategoryName(categories, accountItem.categoryId),
              color: getCategoryColor(accountItem.categoryId, categories),
            }))}
            value={accountItemId}
          />
          <View>
            <Text style={styles.fieldLabel}>Fatura</Text>
            <ChoiceChips
              choices={invoiceChoices}
              onChange={selectInvoice}
              value={invoice}
            />
          </View>
          <SelectField
            fieldLabel="Parcelas"
            onChange={(id) => setInstallments(Number(id))}
            options={Array.from(
              { length: getMaxPurchaseInstallments(invoice) },
              (_, i) => ({
                id: String(i + 1),
                label: `${i + 1}x`,
              }),
            )}
            value={String(installments)}
          />
          {installments > 1 && amount > 0 ? (
            <Text style={styles.hint}>
              {formatInstallmentPreview(
                splitPurchaseAmount(amount, installments),
                valuesHidden,
              )}
            </Text>
          ) : null}
        </>
      ) : null}

      {exceedsExtra ? (
        <Text style={styles.error}>Valor maior que a renda extra do mês.</Text>
      ) : null}

      <View style={modalFormStyles.actions}>
        <Pressable onPress={onClose} style={styles.cancelButton}>
          <Text style={modalFormStyles.cancelButtonText}>Cancelar</Text>
        </Pressable>
        <Pressable
          accessibilityState={{ disabled: !canConfirm }}
          disabled={!canConfirm}
          onPress={confirm}
          style={[styles.confirmButton, canConfirm ? null : styles.disabled]}
        >
          <Text style={modalFormStyles.confirmButtonText}>Lançar compra</Text>
        </Pressable>
      </View>
    </ModalShell>
  );
}

const styles = StyleSheet.create({
  fieldLabel: {
    color: colors.textSecondary,
    letterSpacing: 0,
    marginBottom: 4,
    ...typography.label,
  },
  chipTextDisabled: {
    color: colors.textSecondary,
  },
  hint: {
    color: colors.textSecondary,
    letterSpacing: 0,
    ...typography.bodySmall,
  },
  error: {
    color: colors.negativeText,
    letterSpacing: 0,
    ...typography.bodySmall,
  },
  cancelButton: {
    ...modalFormStyles.cancelButton,
    flexBasis: 0,
    flexGrow: 1,
    minWidth: 0,
  },
  confirmButton: {
    ...modalFormStyles.confirmButton,
    flexBasis: 0,
    flexGrow: 1,
  },
  disabled: {
    opacity: 0.45,
  },
});
