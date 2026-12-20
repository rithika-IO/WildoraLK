import { ScrollView, StyleSheet, Text } from 'react-native'
import { ApiStatus } from '../src/components/ApiStatus.tsx'
import { useHealth } from '../src/hooks/useHealth.ts'
import { API_URL } from '../src/lib/api.ts'
import { colors } from '../src/theme.ts'

export default function HomeScreen() {
  const { data, error } = useHealth()

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Fair turns at every sighting</Text>
      <Text style={styles.text}>
        Sessions, the sightings queue and your turn times will appear here.
      </Text>
      <ApiStatus apiUrl={API_URL} health={data} error={error} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16 },
  heading: { fontSize: 26, fontWeight: '700', color: colors.forest900 },
  text: { fontSize: 16, color: colors.inkMuted },
})
