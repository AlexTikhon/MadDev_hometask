import { request } from '../../../shared/http'
import type { BookingInput, BookingPatch, LocalDate } from '../domain/booking'
import { BOOKINGS_PATH, decodeBooking, decodeBookings } from './contract'

export function createBookingsApi(baseUrl = '') {
  const endpoint = `${baseUrl.replace(/\/+$/, '')}${BOOKINGS_PATH}`
  const bookingUrl = (id: string) => `${endpoint}/${encodeURIComponent(id)}`

  return {
    getBookings(date: LocalDate, signal?: AbortSignal) {
      const params = new URLSearchParams({ date })
      return request(`${endpoint}?${params}`, {
        decode: decodeBookings,
        ...(signal ? { signal } : {}),
      })
    },
    createBooking(input: BookingInput) {
      return request(endpoint, {
        method: 'POST',
        body: input,
        decode: decodeBooking,
      })
    },
    updateBooking(id: string, patch: BookingPatch) {
      return request(bookingUrl(id), {
        method: 'PATCH',
        body: patch,
        decode: decodeBooking,
      })
    },
    deleteBooking(id: string) {
      return request(bookingUrl(id), { method: 'DELETE' })
    },
  }
}

export const { getBookings, createBooking, updateBooking, deleteBooking } =
  createBookingsApi(import.meta.env.VITE_API_BASE_URL)
