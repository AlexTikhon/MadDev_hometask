/** A calendar date in YYYY-MM-DD format. */
export type LocalDate = string

/** A wall-clock time in HH:mm format. */
export type LocalTime = string

export interface BookingInput {
  date: LocalDate
  start: LocalTime
  end: LocalTime
  title?: string
}

export interface Booking extends BookingInput {
  id: string
}

export interface BookingPatch {
  start?: LocalTime
  end?: LocalTime
  /** null explicitly clears the title. */
  title?: string | null
}

/** A half-open interval measured in whole minutes from local midnight. */
export interface MinuteInterval {
  start: number
  end: number
}

export interface RoomClock {
  date: LocalDate
  millisecondsSinceMidnight: number
}

export const WORK_DAY = { start: 9 * 60, end: 18 * 60 } as const
export const MIN_BOOKING_MINUTES = 30
export const MAX_BOOKING_MINUTES = 120
