import { MIN_BOOKING_MINUTES, WORK_DAY } from './booking'
import type { Booking, LocalDate, MinuteInterval, RoomClock } from './booking'
import { MILLISECONDS_PER_MINUTE, toMinuteInterval } from './time'

export function overlaps(
  first: MinuteInterval,
  second: MinuteInterval,
): boolean {
  return first.start < second.end && second.start < first.end
}

/** Returns free windows that can fit a booking on the given date. */
export function getAvailableIntervals(
  date: LocalDate,
  bookings: readonly Booking[],
  clock: RoomClock,
): MinuteInterval[] {
  if (date < clock.date) {
    return []
  }

  const firstPossibleMinute =
    date === clock.date
      ? Math.max(
          WORK_DAY.start,
          Math.ceil(clock.millisecondsSinceMidnight / MILLISECONDS_PER_MINUTE),
        )
      : WORK_DAY.start

  const occupied = bookings
    .filter((booking) => booking.date === date)
    .map(toMinuteInterval)
    .sort((first, second) => first.start - second.start)

  const available: MinuteInterval[] = []
  let cursor = firstPossibleMinute

  for (const interval of occupied) {
    if (interval.start - cursor >= MIN_BOOKING_MINUTES) {
      available.push({ start: cursor, end: interval.start })
    }

    cursor = Math.max(cursor, interval.end)
  }

  if (WORK_DAY.end - cursor >= MIN_BOOKING_MINUTES) {
    available.push({ start: cursor, end: WORK_DAY.end })
  }

  return available
}
