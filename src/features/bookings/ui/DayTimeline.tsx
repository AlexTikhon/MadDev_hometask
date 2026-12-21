import { getFirstBookableMinute } from '../domain/availability'
import { MIN_BOOKING_MINUTES, WORK_DAY } from '../domain/booking'
import type {
  Booking,
  LocalDate,
  MinuteInterval,
  RoomClock,
} from '../domain/booking'
import { toLocalTime, toMinuteInterval } from '../domain/time'
import { BookingCard } from './BookingCard'

type Segment =
  | (MinuteInterval & { kind: 'booked'; booking: Booking })
  | (MinuteInterval & { kind: 'open' | 'short' | 'past' })

function getSegments(
  date: LocalDate,
  bookings: readonly Booking[],
  available: readonly MinuteInterval[],
  clock: RoomClock,
): Segment[] {
  const segments: Segment[] = []
  const firstBookableMinute = getFirstBookableMinute(date, clock)
  let cursor: number = WORK_DAY.start

  function addFreeTime(start: number, end: number) {
    const pastEnd = Math.min(end, firstBookableMinute)
    if (pastEnd > start) {
      segments.push({ kind: 'past', start, end: pastEnd })
    }

    const futureStart = Math.max(start, pastEnd)
    if (end > futureStart) {
      const bookable = available.some(
        (slot) => slot.start === futureStart && slot.end === end,
      )
      segments.push({
        kind: bookable ? 'open' : 'short',
        start: futureStart,
        end,
      })
    }
  }

  for (const booking of bookings) {
    const interval = toMinuteInterval(booking)
    if (cursor < interval.start) addFreeTime(cursor, interval.start)
    segments.push({ kind: 'booked', booking, ...interval })
    cursor = Math.max(cursor, interval.end)
  }

  if (cursor < WORK_DAY.end) addFreeTime(cursor, WORK_DAY.end)
  return segments
}

interface DayTimelineProps {
  date: LocalDate
  clock: RoomClock
  bookings: readonly Booking[]
  available: readonly MinuteInterval[]
  disabled: boolean
  onCreate: (interval: MinuteInterval) => void
  onEdit: (booking: Booking) => void
  onDelete: (booking: Booking) => void
}

export function DayTimeline({
  date,
  clock,
  bookings,
  available,
  disabled,
  onCreate,
  onEdit,
  onDelete,
}: DayTimelineProps) {
  const segments = getSegments(date, bookings, available, clock)

  return (
    <ol
      aria-label="Daily timeline"
      className="relative space-y-3 before:absolute before:inset-y-2 before:left-14 before:w-px before:bg-line sm:before:left-16"
    >
      {segments.map((segment) => {
        const start = toLocalTime(segment.start)
        const end = toLocalTime(segment.end)
        const dot = segment.kind === 'booked' ? 'bg-accent' : 'bg-slate-400'
        return (
          <li
            key={
              segment.kind === 'booked'
                ? segment.booking.id
                : `${segment.kind}-${start}`
            }
            className="grid grid-cols-[3.5rem_minmax(0,1fr)] sm:grid-cols-[4rem_minmax(0,1fr)]"
          >
            <time
              className="pt-3 text-xs font-semibold text-muted tabular-nums sm:text-sm"
              dateTime={start}
            >
              {start}
            </time>
            <div className="relative pl-3 sm:pl-5">
              <span
                aria-hidden="true"
                className={`absolute top-4 -left-1 z-1 size-2.5 rounded-full border-2 border-white ${dot}`}
              />
              {segment.kind === 'booked' ? (
                <BookingCard
                  booking={segment.booking}
                  clock={clock}
                  disabled={disabled}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              ) : (
                <div
                  className={`flex min-h-16 flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 sm:px-4 ${segment.kind === 'open' ? 'border-dashed border-slate-400 bg-white' : 'border-line bg-slate-50'}`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {segment.kind === 'open'
                        ? 'Available'
                        : segment.kind === 'short'
                          ? 'Free · too short'
                          : 'Past time'}
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-muted tabular-nums">
                      {start}–{end}
                      {segment.kind === 'short' &&
                        ` · Minimum ${MIN_BOOKING_MINUTES} min`}
                    </p>
                  </div>
                  {segment.kind === 'open' && (
                    <button
                      type="button"
                      className="button-neutral text-accent"
                      aria-label={`Book ${start}–${end}`}
                      disabled={disabled}
                      onClick={() => onCreate(segment)}
                    >
                      <span
                        aria-hidden="true"
                        className="text-base leading-none"
                      >
                        +
                      </span>{' '}
                      Book
                    </button>
                  )}
                </div>
              )}
            </div>
          </li>
        )
      })}
      <li className="relative text-xs font-semibold text-muted tabular-nums sm:text-sm">
        <time dateTime={toLocalTime(WORK_DAY.end)}>
          {toLocalTime(WORK_DAY.end)}
        </time>
        <span
          aria-hidden="true"
          className="absolute top-1 left-13 z-1 size-2.5 rounded-full border-2 border-white bg-slate-400 sm:left-15"
        />
      </li>
    </ol>
  )
}
