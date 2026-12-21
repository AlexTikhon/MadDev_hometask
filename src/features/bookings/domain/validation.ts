import { overlaps } from './availability'
import { MAX_BOOKING_MINUTES, MIN_BOOKING_MINUTES, WORK_DAY } from './booking'
import type { Booking, BookingInput, RoomClock } from './booking'
import {
  compareStartToClock,
  isLocalDate,
  isLocalTime,
  toMinuteInterval,
  toMinutes,
} from './time'

type BookingValidationCode =
  | 'INVALID_INPUT'
  | 'INVALID_DATE'
  | 'INVALID_TIME'
  | 'INVALID_TITLE'
  | 'DATE_CHANGE_NOT_ALLOWED'
  | 'BOOKING_ALREADY_STARTED'
  | 'END_NOT_AFTER_START'
  | 'OUTSIDE_WORKING_HOURS'
  | 'DURATION_TOO_SHORT'
  | 'DURATION_TOO_LONG'
  | 'START_IN_PAST'
  | 'BOOKING_CONFLICT'

interface InvalidBooking {
  ok: false
  issue: {
    code: BookingValidationCode
    field?: keyof BookingInput
  }
}

export type BookingValidationResult =
  { ok: true; booking: BookingInput } | InvalidBooking

function invalid(
  code: BookingValidationCode,
  field?: keyof BookingInput,
): InvalidBooking {
  return { ok: false, issue: field === undefined ? { code } : { code, field } }
}

export function parseBookingInput(input: unknown): BookingValidationResult {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return invalid('INVALID_INPUT')
  }

  const { date, start, end, title } = input as Record<string, unknown>

  if (!isLocalDate(date)) {
    return invalid('INVALID_DATE', 'date')
  }
  if (!isLocalTime(start)) {
    return invalid('INVALID_TIME', 'start')
  }
  if (!isLocalTime(end)) {
    return invalid('INVALID_TIME', 'end')
  }
  if (title !== undefined && typeof title !== 'string') {
    return invalid('INVALID_TITLE', 'title')
  }

  const trimmedTitle = title?.trim()
  return {
    ok: true,
    booking: trimmedTitle
      ? { date, start, end, title: trimmedTitle }
      : { date, start, end },
  }
}

export function canEditBooking(
  booking: Pick<Booking, 'date' | 'start'>,
  clock: RoomClock,
): boolean {
  return compareStartToClock(booking.date, toMinutes(booking.start), clock) > 0
}

export function validateBooking(
  input: unknown,
  bookings: readonly Booking[],
  clock: RoomClock,
  original?: Booking,
): BookingValidationResult {
  const parsed = parseBookingInput(input)
  if (!parsed.ok) {
    return parsed
  }

  const { booking } = parsed
  if (original && booking.date !== original.date) {
    return invalid('DATE_CHANGE_NOT_ALLOWED', 'date')
  }
  if (original && !canEditBooking(original, clock)) {
    return invalid('BOOKING_ALREADY_STARTED')
  }

  const interval = toMinuteInterval(booking)
  if (interval.start >= interval.end) {
    return invalid('END_NOT_AFTER_START', 'end')
  }
  if (interval.start < WORK_DAY.start) {
    return invalid('OUTSIDE_WORKING_HOURS', 'start')
  }
  if (interval.end > WORK_DAY.end) {
    return invalid('OUTSIDE_WORKING_HOURS', 'end')
  }

  const duration = interval.end - interval.start
  if (duration < MIN_BOOKING_MINUTES) {
    return invalid('DURATION_TOO_SHORT', 'end')
  }
  if (duration > MAX_BOOKING_MINUTES) {
    return invalid('DURATION_TOO_LONG', 'end')
  }
  if (compareStartToClock(booking.date, interval.start, clock) < 0) {
    return invalid(
      'START_IN_PAST',
      booking.date < clock.date ? 'date' : 'start',
    )
  }

  const hasConflict = bookings.some(
    (existing) =>
      existing.date === booking.date &&
      existing.id !== original?.id &&
      overlaps(interval, toMinuteInterval(existing)),
  )

  return hasConflict ? invalid('BOOKING_CONFLICT') : parsed
}
