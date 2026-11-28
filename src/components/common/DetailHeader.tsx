import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';

type HeaderIconButtonProps = {
  accessibilityLabel: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
};

/** Discreet 44×44 icon button for leaving a view; never uses the accent color. */
export function HeaderIconButton({
  accessibilityLabel,
  icon,
  onPress,
}: HeaderIconButtonProps) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      hitSlop={4}
      onPress={onPress}
      style={styles.iconButton}
    >
      <Ionicons color={colors.textPrimary} name={icon} size={22} />
    </Pressable>
  );
}

type DetailHeaderProps = {
  eyebrow?: string;
  /** Shows the back arrow and makes the Android back button call it. */
  onBack?: () => void;
  subtitle?: string;
  title: string;
};

/** Header for drill-down views: back arrow on the left, next to the title. */
export function DetailHeader({ eyebrow, onBack, subtitle, title }: DetailHeaderProps) {
  useEffect(() => {
    if (!onBack) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);

  return (
    <View style={styles.row}>
      {onBack ? (
        <HeaderIconButton
          accessibilityLabel="Voltar"
          icon="arrow-back"
          onPress={onBack}
        />
      ) : null}
      <View style={styles.text}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  iconButton: {
    alignItems: 'center',
    borderRadius: 999,
    height: 44,
    justifyContent: 'center',
    marginLeft: -10,
    width: 44,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    color: colors.textSecondary,
    letterSpacing: 1,
    textTransform: 'uppercase',
    ...typography.label,
  },
  title: {
    color: colors.textPrimary,
    letterSpacing: 0,
    ...typography.sectionTitle,
  },
  subtitle: {
    color: colors.textSecondary,
    letterSpacing: 0,
    ...typography.bodySmall,
  },
});
