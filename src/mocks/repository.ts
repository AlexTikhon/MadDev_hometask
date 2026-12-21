import { decodeBookings } from '../features/bookings/api/contract'
import { overlaps } from '../features/bookings/domain/availability'
import type { Booking } from '../features/bookings/domain/booking'
import { toMinuteInterval } from '../features/bookings/domain/time'
import { getIntervalIssue } from '../features/bookings/domain/validation'

export const BOOKINGS_STORAGE_KEY = 'meeting-room-booking:v1'

type BookingStorage = Pick<Storage, 'getItem' | 'setItem'>

function hasInvalidSchedule(bookings: readonly Booking[]): boolean {
  const sorted = bookings
    .map((booking) => ({
      date: booking.date,
      interval: toMinuteInterval(booking),
    }))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.interval.start - b.interval.start,
    )

  return sorted.some(({ date, interval }, index) => {
    const previous = sorted[index - 1]
    return (
      getIntervalIssue(interval) !== undefined ||
      (previous?.date === date && overlaps(previous.interval, interval))
    )
  })
}

export function createBookingRepository(
  getStorage: () => BookingStorage | undefined,
) {
  return {
    // Keep validation and the write on the same freshly read snapshot.
    read() {
      const storage = getStorage()
      if (!storage) {
        throw new Error('Booking storage is unavailable.')
      }

      const raw = storage.getItem(BOOKINGS_STORAGE_KEY)
      let data: unknown = []
      if (raw !== null) {
        try {
          data = JSON.parse(raw)
        } catch (error) {
          throw new Error('Stored bookings contain invalid JSON.', {
            cause: error,
          })
        }
      }

      const bookings = decodeBookings(data)
      if (
        !bookings ||
        new Set(bookings.map(({ id }) => id)).size !== bookings.length
      ) {
        throw new Error('Stored bookings have an invalid structure.')
      }
      if (hasInvalidSchedule(bookings)) {
        throw new Error('Stored bookings violate schedule rules.')
      }

      const save = (next: Booking[]) =>
        storage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify(next))

      return {
        bookings: bookings as readonly Booking[],
        getById: (id: string) => bookings.find((booking) => booking.id === id),
        create: (booking: Booking) => save([...bookings, booking]),
        update: (booking: Booking) =>
          save(
            bookings.map((existing) =>
              existing.id === booking.id ? booking : existing,
            ),
          ),
        remove: (id: string) =>
          save(bookings.filter((booking) => booking.id !== id)),
      }
    },
  }
}

export type BookingRepository = ReturnType<typeof createBookingRepository>
