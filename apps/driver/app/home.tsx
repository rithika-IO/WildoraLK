import { colomboDate, type Booking } from '@wildoralk/shared'
import { useAuth, useSignedInMe } from '@wildoralk/ui/auth'
import { useState } from 'react'
import { ActivityIndicator, Alert, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { ApiStatus } from '../src/components/ApiStatus.tsx'
import { Banner } from '../src/components/Banner.tsx'
import { Button } from '../src/components/Button.tsx'
import { DayPicker } from '../src/components/DayPicker.tsx'
import { ParkPackCard } from '../src/components/ParkPackCard.tsx'
import { Screen } from '../src/components/Screen.tsx'
import { SessionCard } from '../src/components/SessionCard.tsx'
import { useHealth } from '../src/hooks/useHealth.ts'
import {
  useBookSession,
  useCancelBooking,
  useMyBookings,
  useSessions,
} from '../src/hooks/useSessions.ts'
import { API_URL } from '../src/lib/api.ts'
import { messageFor } from '../src/lib/errors.ts'
import { dayLabel, slotLabel } from '../src/lib/sessionText.ts'
import { colors } from '../src/theme.ts'

/**
 * D-05, booking part (US03): pick a day, see the places left, book or cancel. Starting a trip
 * from a booking comes with the trip QR story.
 */
export default function HomeScreen() {
  const me = useSignedInMe()
  const { signOut } = useAuth()
  const [date, setDate] = useState(() => colomboDate())
  const day = useSessions(date)
  const bookings = useMyBookings()
  const book = useBookSession()
  const cancel = useCancelBooking()
  const busy = book.isPending || cancel.isPending
  const problem = book.error ?? cancel.error ?? day.error ?? bookings.error

  // A message about one action should not stay on screen after the next one.
  function clearMessages() {
    book.reset()
    cancel.reset()
  }

  function confirmCancel(booking: Booking) {
    const { weekday, day: label } = dayLabel(booking.date)
    Alert.alert(
      'Cancel this booking?',
      `${weekday} ${label}, ${slotLabel(booking.slot)}. Another driver can take your place.`,
      [
        { text: 'Keep booking', style: 'cancel' },
        {
          text: 'Cancel booking',
          style: 'destructive',
          onPress: () => {
            clearMessages()
            cancel.mutate(booking.bookingId)
          },
        },
      ],
    )
  }

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={false}
          onRefresh={() => {
            void day.refetch()
            void bookings.refetch()
          }}
        />
      }
    >
      <Text style={styles.heading}>Welcome, {me?.user.fullName ?? 'driver'}</Text>

      {bookings.data && bookings.data.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.subheading}>Your bookings</Text>
          {bookings.data.map((booking) => (
            <View key={booking.bookingId} style={styles.booking}>
              <Text style={styles.bookingTitle}>
                {dayLabel(booking.date).weekday} {dayLabel(booking.date).day}
              </Text>
              <Text style={styles.text}>
                {slotLabel(booking.slot)}, {booking.block}
              </Text>
              <Text style={styles.text}>Jeep {booking.jeepRegNo}</Text>
              <Button
                label="Cancel booking"
                variant="secondary"
                disabled={busy}
                onPress={() => confirmCancel(booking)}
              />
            </View>
          ))}
        </View>
      ) : null}

      <ParkPackCard />

      <Text style={styles.subheading}>Book a session</Text>
      <DayPicker
        value={date}
        onChange={(next) => {
          clearMessages()
          setDate(next)
        }}
      />

      {problem ? <Banner tone="error" message={messageFor(problem)} /> : null}
      {book.isSuccess ? <Banner tone="info" message="Your place is booked." /> : null}
      {cancel.isSuccess ? <Banner tone="info" message="Your booking is cancelled." /> : null}
      {day.isPending ? <ActivityIndicator color={colors.forest900} /> : null}

      {day.data?.sessions.map((session) => (
        <SessionCard
          key={session.sessionId}
          session={session}
          booking={book.isPending && book.variables === session.sessionId}
          disabled={busy}
          onBook={() => {
            clearMessages()
            book.mutate(session.sessionId)
          }}
        />
      ))}

      {__DEV__ ? <DevApiStatus /> : null}
      <Button label="Log out" variant="link" onPress={() => void signOut()} />
    </Screen>
  )
}

/** Development builds only: shows at a glance whether the phone can reach the API. */
function DevApiStatus() {
  const { data, error } = useHealth()
  return <ApiStatus apiUrl={API_URL} health={data} error={error} />
}

const styles = StyleSheet.create({
  heading: { fontSize: 26, fontWeight: '700', color: colors.forest900 },
  subheading: { fontSize: 19, fontWeight: '700', color: colors.ink },
  section: { gap: 12 },
  booking: { backgroundColor: colors.forest100, borderRadius: 16, padding: 18, gap: 6 },
  bookingTitle: { fontSize: 18, fontWeight: '700', color: colors.forest900 },
  text: { fontSize: 16, lineHeight: 23, color: colors.ink },
})
