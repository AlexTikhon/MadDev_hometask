import type { RefObject } from 'react'
import type { Booking } from '../domain/booking'
import { ConfirmationDialog } from './ConfirmationDialog'
import type { BookingFeedback } from './feedback'
import { formatDate } from './format'

interface DeleteBookingDialogProps {
  booking: Booking
  issue: BookingFeedback | null
  pending: boolean
  fallbackFocus: RefObject<HTMLHeadingElement | null>
  onConfirm: () => void
  onCancel: () => void
}

export function DeleteBookingDialog({
  booking,
  issue,
  pending,
  fallbackFocus,
  onConfirm,
  onCancel,
}: DeleteBookingDialogProps) {
  return (
    <ConfirmationDialog
      title="Delete booking?"
      confirmLabel={pending ? 'Deleting…' : 'Delete'}
      pending={pending}
      confirmDisabled={Boolean(issue?.missing)}
      fallbackFocus={fallbackFocus}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p className="rounded-xl bg-slate-50 px-3 py-2.5">
        <strong className="block text-ink wrap-anywhere">
          {booking.title ?? 'Reserved'}
        </strong>
        <time dateTime={booking.date}>{formatDate(booking.date)}</time>
        <br />
        <span className="tabular-nums">
          {booking.start}–{booking.end}
        </span>
      </p>
      {issue && (
        <p role="alert" className="text-rose-800">
          {issue.message}
        </p>
      )}
    </ConfirmationDialog>
  )
}
