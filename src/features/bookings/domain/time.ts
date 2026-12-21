import type {
  BookingInput,
  LocalDate,
  LocalTime,
  MinuteInterval,
  RoomClock,
} from './booking'

export const ROOM_TIME_ZONE = 'Europe/Warsaw'
export const MILLISECONDS_PER_MINUTE = 60_000

const MINUTES_PER_HOUR = 60
const DAYS_PER_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

const roomDateTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: ROOM_TIME_ZONE,
  calendar: 'gregory',
  numberingSystem: 'latn',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

export function isLocalDate(value: unknown): value is LocalDate {
  if (
    typeof value !== 'string' ||
    value.length !== 10 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false
  }

  const [year, month, day] = value.split('-').map(Number)
  if (year < 1 || month < 1 || month > 12 || day < 1) {
    return false
  }

  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = month === 2 && isLeapYear ? 29 : DAYS_PER_MONTH[month - 1]
  return day <= daysInMonth
}

export function isLocalTime(value: unknown): value is LocalTime {
  return (
    typeof value === 'string' &&
    value.length === 5 &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
  )
}

/** Uses the UTC calendar only as a timezone-independent calendar for a plain date. */
export function shiftCalendarDate(date: LocalDate, days: -1 | 1): LocalDate {
  const calendar = new Date(`${date}T00:00:00Z`)
  calendar.setUTCDate(calendar.getUTCDate() + days)
  const shifted = calendar.toISOString().split('T')[0]
  return isLocalDate(shifted) ? shifted : date
}

export function toMinutes(time: LocalTime): number {
  if (!isLocalTime(time)) {
    throw new RangeError('Expected a time in HH:mm format.')
  }

  const [hours, minutes] = time.split(':').map(Number)
  return hours * MINUTES_PER_HOUR + minutes
}

export function toLocalTime(minutes: number): LocalTime {
  if (
    !Number.isInteger(minutes) ||
    minutes < 0 ||
    minutes >= 24 * MINUTES_PER_HOUR
  ) {
    throw new RangeError('Expected a whole minute between 00:00 and 23:59.')
  }

  const hours = Math.floor(minutes / MINUTES_PER_HOUR)
  const remainder = minutes % MINUTES_PER_HOUR
  return `${String(hours).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
}

export function toMinuteInterval({
  start,
  end,
}: Pick<BookingInput, 'start' | 'end'>): MinuteInterval {
  return { start: toMinutes(start), end: toMinutes(end) }
}

export function getRoomClock(instant: Date): RoomClock {
  const { year, month, day, hour, minute, second } = Object.fromEntries(
    roomDateTime
      .formatToParts(instant)
      .map(({ type, value }) => [type, value] as const),
  )

  return {
    date: `${year.padStart(4, '0')}-${month}-${day}`,
    millisecondsSinceMidnight:
      (Number(hour) * MINUTES_PER_HOUR + Number(minute)) *
        MILLISECONDS_PER_MINUTE +
      Number(second) * 1_000 +
      instant.getUTCMilliseconds(),
  }
}

/** Returns a negative number before the room clock, zero at it, and a positive number after it. */
export function compareStartToClock(
  date: LocalDate,
  startMinute: number,
  clock: RoomClock,
): number {
  if (date !== clock.date) {
    return date < clock.date ? -1 : 1
  }

  return startMinute * MILLISECONDS_PER_MINUTE - clock.millisecondsSinceMidnight
}
