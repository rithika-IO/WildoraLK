import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'
import { colors } from '../theme.ts'

interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string
  hint?: string
  error?: string | undefined
}

/**
 * A labelled input with an error state that does not rely on colour alone (D-01b): a thicker
 * red border, an "!" mark, and a message that starts with "Error:". Screen readers announce
 * the message when it appears.
 */
export function TextField({ label, hint, error, ...inputProps }: TextFieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <View style={[styles.inputRow, error ? styles.inputRowError : null]}>
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ? `Error: ${error}` : hint}
          placeholderTextColor={colors.inkMuted}
          style={styles.input}
          {...inputProps}
        />
        {error ? (
          <Text style={styles.alert} accessibilityElementsHidden>
            !
          </Text>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          Error: {error}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 16, fontWeight: '600', color: colors.ink },
  hint: { fontSize: 14, color: colors.inkMuted },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.inkMuted,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
  },
  inputRowError: { borderWidth: 2, borderColor: colors.danger700 },
  input: { flex: 1, fontSize: 17, color: colors.ink, paddingVertical: 12 },
  alert: {
    width: 24,
    height: 24,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.danger700,
    color: colors.white,
    textAlign: 'center',
    fontWeight: '800',
    lineHeight: 24,
  },
  error: { fontSize: 14, fontWeight: '600', color: colors.danger700 },
})
