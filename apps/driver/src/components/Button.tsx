import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native'
import { colors } from '../theme.ts'

interface ButtonProps {
  label: string
  onPress: () => void
  variant?: 'primary' | 'secondary' | 'link'
  loading?: boolean
  disabled?: boolean
}

/**
 * The app's one button. Primary and secondary are 56 px tall and full width (D-01 notes):
 * easy to hit in a moving jeep. While `loading`, it shows a spinner and ignores presses, so a
 * double tap cannot submit a form twice.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
}: ButtonProps) {
  const inactive = disabled || loading
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        pressed && styles.pressed,
        inactive && styles.inactive,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? colors.cream : colors.forest900} />
      ) : (
        <Text style={[styles.label, variant !== 'primary' && styles.labelDark]}>{label}</Text>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  base: { minHeight: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: colors.forest900 },
  secondary: { backgroundColor: colors.white, borderWidth: 2, borderColor: colors.forest900 },
  link: { minHeight: 44, backgroundColor: 'transparent' },
  pressed: { opacity: 0.85 },
  inactive: { opacity: 0.5 },
  label: { fontSize: 17, fontWeight: '700', color: colors.cream },
  labelDark: { color: colors.forest900 },
})
