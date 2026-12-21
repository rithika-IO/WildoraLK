import type { ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  type ScrollViewProps,
} from 'react-native'

/**
 * Scrollable page that moves out of the keyboard's way, so the submit button at the end of a
 * form is always reachable (D-01: "the form scrolls; the button stays at the end").
 */
export function Screen({
  children,
  refreshControl,
}: {
  children: ReactNode
  refreshControl?: ScrollViewProps['refreshControl']
}) {
  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 20, gap: 18, paddingBottom: 40 },
})
