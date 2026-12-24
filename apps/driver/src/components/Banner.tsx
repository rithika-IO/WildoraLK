import { StyleSheet, Text, View } from 'react-native'
import { colors } from '../theme.ts'

/** A message box at the top of a form or screen: problems in red, information in green. */
export function Banner({ tone, message }: { tone: 'error' | 'info'; message: string }) {
  const error = tone === 'error'
  return (
    <View
      style={[styles.box, error ? styles.error : styles.info]}
      accessibilityLiveRegion="polite"
      accessibilityRole={error ? 'alert' : 'text'}
    >
      <Text style={[styles.text, { color: error ? colors.danger700 : colors.forest800 }]}>
        {error ? 'Error: ' : ''}
        {message}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { borderRadius: 12, padding: 14, borderWidth: 1 },
  error: { backgroundColor: colors.danger50, borderColor: colors.danger700 },
  info: { backgroundColor: colors.forest100, borderColor: colors.forest700 },
  text: { fontSize: 15, lineHeight: 21 },
})
