import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { EditableAmountInput } from './EditableAmountInput';

type AmountFieldProps = {
  onChangeValue: (value: number) => void;
  value: number;
};

/**
 * Amount box for quick-entry modals, styled like `SelectField`: a `VALOR`
 * caption inside, a fixed `R$` on the left and digits growing from the right.
 */
export function AmountField({ onChangeValue, value }: AmountFieldProps) {
  return (
    <View style={styles.box}>
      <Text style={styles.caption}>Valor</Text>
      <View style={styles.row}>
        <Text style={styles.currency}>R$</Text>
        <EditableAmountInput
          autoFocus
          immediate
          onChangeValue={onChangeValue}
          style={styles.input}
          value={value}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.borderStrong,
    borderRadius: 12,
    borderWidth: 1,
    gap: 2,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  caption: {
    color: colors.textSecondary,
    letterSpacing: 0,
    textTransform: 'uppercase',
    ...typography.label,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  currency: {
    color: colors.textSecondary,
    letterSpacing: 0,
    ...typography.button,
  },
  input: {
    color: colors.textPrimary,
    flex: 1,
    letterSpacing: 0,
    padding: 0,
    textAlign: 'right',
    ...typography.input,
  },
});
