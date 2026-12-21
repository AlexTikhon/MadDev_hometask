import type { Booking, RoomClock } from '../domain/booking'
import { compareStartToClock, toMinutes } from '../domain/time'
import { canEditBooking } from '../domain/validation'

interface BookingCardProps {
  booking: Booking
  clock: RoomClock
  disabled: boolean
  onEdit: (booking: Booking) => void
  onDelete: (booking: Booking) => void
}

export function BookingCard({
  booking,
  clock,
  disabled,
  onEdit,
  onDelete,
}: BookingCardProps) {
  const title = booking.title ?? 'Reserved'
  const canEdit = canEditBooking(booking, clock)
  const status = canEdit
    ? 'Booked'
    : compareStartToClock(booking.date, toMinutes(booking.end), clock) > 0
      ? 'In progress'
      : 'Ended'

  return (
    <article className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-indigo-200 border-l-[3px] border-l-accent bg-tint px-3 py-2.5 sm:px-4">
      <div className="min-w-0 flex-1 basis-36">
        <h3 className="font-semibold wrap-anywhere">{title}</h3>
        <p className="mt-1 text-[13px] leading-5 text-accent">
          <span className="font-semibold">{status}</span>
          <span aria-hidden="true" className="mx-1.5">
            ·
          </span>
          <span className="tabular-nums">
            {booking.start}–{booking.end}
          </span>
        </p>
      </div>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          className="button-neutral"
          disabled={disabled || !canEdit}
          aria-label={`Edit ${title}, ${booking.start}`}
          onClick={() => onEdit(booking)}
        >
          Edit
        </button>
        <button
          type="button"
          className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-55"
          aria-label={`Delete ${title}, ${booking.start}`}
          disabled={disabled}
          onClick={() => onDelete(booking)}
        >
          Delete
        </button>
      </div>
    </article>
  )
}
