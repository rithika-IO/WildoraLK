import type { ParkSession } from '@wildoralk/shared'
import { StyleSheet, Text, View } from 'react-native'
import { slotLabel, whyNotBookable } from '../lib/sessionText.ts'
import { colors } from '../theme.ts'
import { Button } from './Button.tsx'

interface SessionCardProps {
  session: ParkSession
  /** True while this card's booking is being sent. */
  booking: boolean
  /** True while any booking or cancellation is being sent. */
  disabled: boolean
  onBook: () => void
}

/** One session on D-05: when, how many places are left, and one clear action. */
export function SessionCard({ session, booking, disabled, onBook }: SessionCardProps) {
  const reason = whyNotBookable(session, new Date())
  const mine = session.myBookingId !== null
  const places = session.placesLeft === 1 ? '1 place left' : `${session.placesLeft} places left`

  return (
    <View style={[styles.card, mine && styles.mine]}>
      <Text style={styles.title}>{slotLabel(session.slot)}</Text>
      <Text style={styles.block}>{session.block}</Text>
      <Text style={[styles.places, session.placesLeft === 0 && styles.none]}>
        {places} <Text style={styles.of}>of {session.capacity}</Text>
      </Text>
      {mine ? (
        <Text style={styles.booked}>{'\u2713'} You have a place in this session</Text>
      ) : (
        <Button
          label={reason ?? 'Book this session'}
          onPress={onBook}
          loading={booking}
          disabled={reason !== null || disabled}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.white,
    padding: 18,
    gap: 8,
  },
  mine: { borderColor: colors.forest700 },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  block: { fontSize: 15, color: colors.inkMuted },
  places: { fontSize: 22, fontWeight: '700', color: colors.forest800 },
  none: { color: colors.danger700 },
  of: { fontSize: 15, fontWeight: '400', color: colors.inkMuted },
  booked: { fontSize: 16, fontWeight: '700', color: colors.forest800, paddingVertical: 8 },
})
