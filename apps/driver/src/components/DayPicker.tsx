import { BOOKING_WINDOW_DAYS, colomboDate } from '@wildoralk/shared'
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native'
import { dayLabel } from '../lib/sessionText.ts'
import { colors } from '../theme.ts'

/** The bookable days as large buttons: quicker than a calendar when there are only seven. */
export function DayPicker({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  const now = new Date()
  const dates = Array.from({ length: BOOKING_WINDOW_DAYS }, (_, day) => colomboDate(now, day))
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {dates.map((date, index) => {
        const selected = date === value
        const { weekday, day } = dayLabel(date)
        return (
          <Pressable
            key={date}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`${weekday} ${day}`}
            onPress={() => onChange(date)}
            style={[styles.day, selected && styles.selected]}
          >
            <Text style={[styles.weekday, selected && styles.selectedText]}>
              {index === 0 ? 'Today' : weekday}
            </Text>
            <Text style={[styles.date, selected && styles.selectedText]}>{day}</Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  row: { gap: 10 },
  day: {
    minWidth: 76,
    minHeight: 60,
    borderRadius: 14,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  selected: { backgroundColor: colors.forest900 },
  weekday: { fontSize: 14, color: colors.inkMuted },
  date: { fontSize: 16, fontWeight: '700', color: colors.ink },
  selectedText: { color: colors.cream },
})
