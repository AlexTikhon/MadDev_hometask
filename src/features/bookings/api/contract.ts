import type { HttpErrorBody } from '../../../shared/http'
import type { Booking } from '../domain/booking'
import { parseBookingInput } from '../domain/validation'

export const BOOKINGS_PATH = '/api/bookings'

export type BookingApiErrorCode =
  | 'INVALID_REQUEST'
  | 'VALIDATION_FAILED'
  | 'BOOKING_NOT_FOUND'
  | 'BOOKING_CONFLICT'
  | 'INTERNAL_ERROR'

export interface BookingApiErrorBody extends HttpErrorBody {
  code: BookingApiErrorCode
}

export function decodeBooking(value: unknown): Booking | undefined {
  if (typeof value !== 'object' || value === null || !('id' in value)) {
    return undefined
  }

  const { id } = value
  if (typeof id !== 'string' || id.trim().length === 0) {
    return undefined
  }

  const parsed = parseBookingInput(value)
  return parsed.ok ? { id, ...parsed.booking } : undefined
}

export function decodeBookings(value: unknown): Booking[] | undefined {
  if (!Array.isArray(value)) {
    return undefined
  }

  const bookings: Booking[] = []
  for (const entry of value) {
    const booking = decodeBooking(entry)
    if (!booking) {
      return undefined
    }
    bookings.push(booking)
  }
  return bookings
}
