import { Pressable, Text, View } from 'react-native';

import { maskCurrency } from '../../lib/formatters';
import {
  getMonthPurchases,
  summarizePurchasesBySource,
  sumPurchases,
} from '../../lib/purchase';
import { shortcutCardStyles } from '../../theme/sharedStyles';
import type { MonthNumber, PurchaseRecord } from '../../types/finance';
import { PurchaseSourceBars } from './PurchaseSourceBars';

type PurchaseSummaryCardProps = {
  current: { year: number; month: MonthNumber };
  onOpen: () => void;
  purchases: PurchaseRecord[];
  valuesHidden: boolean;
};

export function PurchaseSummaryCard({
  current,
  onOpen,
  purchases,
  valuesHidden,
}: PurchaseSummaryCardProps) {
  const monthPurchases = getMonthPurchases(purchases, current.year, current.month);
  const count = monthPurchases.length;

  return (
    <Pressable onPress={onOpen} style={shortcutCardStyles.card}>
      <View style={shortcutCardStyles.left}>
        <Text style={shortcutCardStyles.title}>Compras do mês</Text>
        <Text style={shortcutCardStyles.hint}>
          {count === 0
            ? 'Nenhuma compra neste mês.'
            : `${maskCurrency(sumPurchases(monthPurchases), valuesHidden)} · ${count} ${count === 1 ? 'compra' : 'compras'}`}
        </Text>
        {count > 0 ? (
          <PurchaseSourceBars
            showShare={false}
            sources={summarizePurchasesBySource(monthPurchases)}
            valuesHidden={valuesHidden}
          />
        ) : null}
      </View>
      <View style={shortcutCardStyles.button}>
        <Text style={shortcutCardStyles.buttonText}>Detalhes</Text>
      </View>
    </Pressable>
  );
}
