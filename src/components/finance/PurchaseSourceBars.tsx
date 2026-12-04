import { StyleSheet, Text, View } from 'react-native';

import { maskCurrency } from '../../lib/formatters';
import type { PurchaseSourceTotal } from '../../lib/purchase';
import { colors } from '../../theme/colors';
import { shortcutCardStyles } from '../../theme/sharedStyles';
import { typography } from '../../theme/typography';

type PurchaseSourceBarsProps = {
  showShare: boolean;
  sources: PurchaseSourceTotal[];
  valuesHidden: boolean;
};

/** One row per purchase source: label, share bar, amount and optional percentage. */
export function PurchaseSourceBars({
  showShare,
  sources,
  valuesHidden,
}: PurchaseSourceBarsProps) {
  return (
    <View style={styles.list}>
      {sources.map((source) => (
        <View key={source.key} style={styles.row}>
          <Text style={styles.label}>{source.label}</Text>
          <View style={[shortcutCardStyles.progressTrack, styles.track]}>
            <View
              style={[
                shortcutCardStyles.progressFill,
                styles.fill,
                { width: `${source.share * 100}%` },
              ]}
            />
          </View>
          <Text style={styles.amount}>{maskCurrency(source.total, valuesHidden)}</Text>
          {showShare ? (
            <Text style={styles.share}>{Math.round(source.share * 100)}%</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 6, marginTop: 6 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  label: {
    color: colors.textPrimary,
    letterSpacing: 0,
    width: 28,
    ...typography.label,
  },
  track: { flex: 1 },
  fill: { backgroundColor: colors.accent },
  amount: {
    color: colors.textSecondary,
    letterSpacing: 0,
    minWidth: 92,
    textAlign: 'right',
    ...typography.bodySmall,
  },
  share: {
    color: colors.textSecondary,
    letterSpacing: 0,
    minWidth: 40,
    textAlign: 'right',
    ...typography.bodySmall,
  },
});
