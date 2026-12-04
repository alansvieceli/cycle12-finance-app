import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatMonthLabel, maskCurrency } from '../../lib/formatters';
import {
  getMonthPurchases,
  groupPastPurchaseMonths,
  summarizePurchasesBySource,
  sumPurchases,
} from '../../lib/purchase';
import { colors } from '../../theme/colors';
import { panelStyles } from '../../theme/sharedStyles';
import { typography } from '../../theme/typography';
import type { MonthNumber, PurchaseRecord } from '../../types/finance';
import { DetailHeader } from '../common/DetailHeader';
import { PurchaseSourceBars } from './PurchaseSourceBars';

type PurchaseHistoryViewProps = {
  current: { year: number; month: MonthNumber };
  onClose: () => void;
  purchases: PurchaseRecord[];
  valuesHidden: boolean;
};

function PurchaseRows({
  records,
  valuesHidden,
}: {
  records: PurchaseRecord[];
  valuesHidden: boolean;
}) {
  return (
    <View style={styles.rows}>
      {records.map((record) => (
        <View key={record.id} style={styles.row}>
          <Text style={styles.date}>
            {record.date.slice(8, 10)}/{record.date.slice(5, 7)}
          </Text>
          <Text style={styles.badge}>{record.label}</Text>
          <Text style={styles.amount}>{maskCurrency(record.amount, valuesHidden)}</Text>
          {record.method === 'card' && record.invoiceMonth && record.invoiceYear ? (
            <Text style={styles.detail}>
              {`${record.installments ?? 1}x · Fatura ${formatMonthLabel(record.invoiceYear, record.invoiceMonth)}`}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function PurchaseHistoryView({
  current,
  onClose,
  purchases,
  valuesHidden,
}: PurchaseHistoryViewProps) {
  const [openMonths, setOpenMonths] = useState<string[]>([]);
  const monthPurchases = getMonthPurchases(purchases, current.year, current.month);
  const pastMonths = groupPastPurchaseMonths(purchases, current);

  function toggleMonth(key: string) {
    setOpenMonths((open) =>
      open.includes(key) ? open.filter((item) => item !== key) : [...open, key],
    );
  }

  return (
    <View style={styles.container}>
      <DetailHeader
        eyebrow="Compras"
        onBack={onClose}
        subtitle="O que entrou no cartão e na renda extra."
        title={formatMonthLabel(current.year, current.month)}
      />

      <View style={panelStyles.panel}>
        {monthPurchases.length === 0 ? (
          <Text style={styles.empty}>Nenhuma compra neste mês.</Text>
        ) : (
          <>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>
                {maskCurrency(sumPurchases(monthPurchases), valuesHidden)}
              </Text>
            </View>
            <PurchaseSourceBars
              showShare
              sources={summarizePurchasesBySource(monthPurchases)}
              valuesHidden={valuesHidden}
            />
            <PurchaseRows records={monthPurchases} valuesHidden={valuesHidden} />
          </>
        )}
      </View>

      {pastMonths.length > 0 ? (
        <View style={panelStyles.panel}>
          <Text style={styles.sectionLabel}>Meses anteriores</Text>
          {pastMonths.map((past) => {
            const key = `${past.year}-${past.month}`;
            const isOpen = openMonths.includes(key);

            return (
              <View key={key}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  onPress={() => toggleMonth(key)}
                  style={styles.pastRow}
                >
                  <Text style={styles.pastMonth}>
                    {formatMonthLabel(past.year, past.month)}
                  </Text>
                  <Text style={styles.pastLabels}>{past.labels.join(' · ')}</Text>
                  <Text style={styles.amount}>
                    {maskCurrency(past.total, valuesHidden)}
                  </Text>
                  <Text style={styles.chevron}>{isOpen ? '▾' : '▸'}</Text>
                </Pressable>
                {isOpen ? (
                  <PurchaseRows records={past.records} valuesHidden={valuesHidden} />
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  empty: { color: colors.textSecondary, letterSpacing: 0, ...typography.body },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between' },
  totalLabel: { color: colors.textSecondary, letterSpacing: 0, ...typography.body },
  totalValue: {
    color: colors.textPrimary,
    letterSpacing: 0,
    ...typography.amountSmall,
  },
  rows: { gap: 8, marginTop: 12 },
  row: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  date: { color: colors.textSecondary, letterSpacing: 0, ...typography.bodySmall },
  badge: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: 6,
    color: colors.textPrimary,
    letterSpacing: 0,
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 2,
    ...typography.label,
  },
  amount: { color: colors.textPrimary, letterSpacing: 0, ...typography.bodySmall },
  detail: { color: colors.textSecondary, letterSpacing: 0, ...typography.bodySmall },
  sectionLabel: {
    color: colors.textSecondary,
    letterSpacing: 1,
    textTransform: 'uppercase',
    ...typography.label,
  },
  pastRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    minHeight: 44,
  },
  pastMonth: { color: colors.textPrimary, letterSpacing: 0, ...typography.body },
  pastLabels: {
    color: colors.textSecondary,
    flex: 1,
    letterSpacing: 0,
    ...typography.bodySmall,
  },
  chevron: { color: colors.textSecondary, ...typography.body },
});
