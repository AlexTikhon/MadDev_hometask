import { useMutation, useQueryClient } from '@tanstack/react-query'
import { HttpError } from '../../../shared/http'
import { createBooking, deleteBooking, updateBooking } from '../api/bookingsApi'
import type { BookingPatch, LocalDate } from '../domain/booking'
import { bookingsKey } from './useBookings'

function useScheduleMutation<TData, TInput extends { date: LocalDate }>(
  mutationFn: (input: TInput) => Promise<TData>,
) {
  const client = useQueryClient()
  function refresh(date: LocalDate) {
    // Let the query report refresh failures independently of the completed write.
    void client.invalidateQueries({ queryKey: bookingsKey(date), exact: true })
  }
  return useMutation({
    mutationFn,
    onSuccess: (_result, { date }) => refresh(date),
    onError: (error, { date }) => {
      if (
        error instanceof HttpError &&
        (error.status === 409 || error.status === 404)
      ) {
        refresh(date)
      }
    },
  })
}

export function useCreateBooking() {
  return useScheduleMutation(createBooking)
}

export function useUpdateBooking() {
  return useScheduleMutation(
    ({ id, patch }: { date: LocalDate; id: string; patch: BookingPatch }) =>
      updateBooking(id, patch),
  )
}

export function useDeleteBooking() {
  return useScheduleMutation(({ id }: { date: LocalDate; id: string }) =>
    deleteBooking(id),
  )
}
