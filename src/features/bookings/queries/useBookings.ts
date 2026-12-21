import { useQuery } from '@tanstack/react-query'
import { getBookings } from '../api/bookingsApi'
import type { LocalDate } from '../domain/booking'

export function bookingsKey(date: LocalDate) {
  return ['bookings', date] as const
}

export function useBookings(date: LocalDate) {
  return useQuery({
    queryKey: bookingsKey(date),
    queryFn: ({ signal }) => getBookings(date, signal),
  })
}
