import { describe, expect, it } from 'vitest'
import type { Booking, BookingInput, RoomClock } from './booking'
import {
  canEditBooking,
  parseBookingInput,
  validateBooking,
} from './validation'

const date = '2026-02-18'
const clock: RoomClock = {
  date: '2026-02-17',
  millisecondsSinceMidnight: 36_000_000,
}

const draft: BookingInput = { date, start: '10:00', end: '11:00' }
const existing: Booking = { id: 'existing', ...draft }

describe('booking input format', () => {
  it.each([
    [null, { code: 'INVALID_INPUT' }],
    [[], { code: 'INVALID_INPUT' }],
    [{}, { code: 'INVALID_DATE', field: 'date' }],
    [
      { ...draft, start: 600 },
      { code: 'INVALID_TIME', field: 'start' },
    ],
    [
      { ...draft, end: '24:00' },
      { code: 'INVALID_TIME', field: 'end' },
    ],
    [
      { ...draft, title: null },
      { code: 'INVALID_TITLE', field: 'title' },
    ],
  ])('rejects invalid input %j with a domain issue', (input, issue) => {
    expect(parseBookingInput(input)).toEqual({ ok: false, issue })
  })

  it('trims titles and omits whitespace-only titles', () => {
    expect(parseBookingInput({ ...draft, title: '  Daily sync  ' })).toEqual({
      ok: true,
      booking: { ...draft, title: 'Daily sync' },
    })
    expect(parseBookingInput({ ...draft, title: '   ' })).toStrictEqual({
      ok: true,
      booking: draft,
    })
  })
})

describe('working hours and duration', () => {
  it.each([
    ['09:00', '09:30'],
    ['17:30', '18:00'],
    ['10:13', '10:43'],
    ['10:00', '12:00'],
  ])('accepts %s–%s', (start, end) => {
    const booking = { date, start, end }
    expect(validateBooking(booking, [], clock)).toEqual({ ok: true, booking })
  })

  it.each([
    ['08:59', '09:30', 'OUTSIDE_WORKING_HOURS', 'start'],
    ['17:30', '18:01', 'OUTSIDE_WORKING_HOURS', 'end'],
    ['10:00', '10:29', 'DURATION_TOO_SHORT', 'end'],
    ['10:00', '12:01', 'DURATION_TOO_LONG', 'end'],
    ['10:00', '10:00', 'END_NOT_AFTER_START', 'end'],
    ['11:00', '10:00', 'END_NOT_AFTER_START', 'end'],
  ])('rejects %s–%s with %s on %s', (start, end, code, field) => {
    expect(validateBooking({ date, start, end }, [], clock)).toEqual({
      ok: false,
      issue: { code, field },
    })
  })
})

describe('booking conflicts', () => {
  it.each([
    ['09:30', '11:30'],
    ['09:30', '10:30'],
    ['10:30', '11:30'],
    ['10:15', '10:45'],
    ['10:00', '11:00'],
  ])('rejects %s–%s against 10:00–11:00', (start, end) => {
    expect(validateBooking({ date, start, end }, [existing], clock)).toEqual({
      ok: false,
      issue: { code: 'BOOKING_CONFLICT' },
    })
  })

  it.each([
    ['09:30', '10:00'],
    ['11:00', '11:30'],
    ['13:00', '14:00'],
  ])('accepts %s–%s against 10:00–11:00', (start, end) => {
    const booking = { date, start, end }
    expect(validateBooking(booking, [existing], clock)).toEqual({
      ok: true,
      booking,
    })
  })

  it('accepts the same times on another date', () => {
    const booking = { ...draft, date: '2026-02-19' }
    expect(validateBooking(booking, [existing], clock)).toEqual({
      ok: true,
      booking,
    })
  })
})

describe('editing bookings', () => {
  it('allows future bookings to be edited and excludes the original ID from conflict checks', () => {
    const booking = { ...draft, end: '10:45' }
    expect(canEditBooking(existing, clock)).toBe(true)
    expect(validateBooking(booking, [existing], clock, existing)).toEqual({
      ok: true,
      booking,
    })
  })

  it('rejects an edit that would overlap a different booking', () => {
    const next: Booking = { id: 'next', date, start: '11:00', end: '12:00' }
    expect(
      validateBooking(
        { ...draft, end: '11:15' },
        [existing, next],
        clock,
        existing,
      ),
    ).toEqual({
      ok: false,
      issue: { code: 'BOOKING_CONFLICT' },
    })
  })

  it('rejects changing the booking date', () => {
    expect(
      validateBooking(
        { ...draft, date: '2026-02-19' },
        [existing],
        clock,
        existing,
      ),
    ).toEqual({
      ok: false,
      issue: { code: 'DATE_CHANGE_NOT_ALLOWED', field: 'date' },
    })
  })

  it.each([
    ['2026-02-17', '10:00', '11:00'],
    ['2026-02-17', '09:30', '10:30'],
    ['2026-02-17', '09:00', '10:00'],
    ['2026-02-16', '14:00', '15:00'],
  ])('rejects editing the original %s booking %s–%s', (date, start, end) => {
    const original = { id: 'original', date, start, end }
    expect(canEditBooking(original, clock)).toBe(false)
    expect(
      validateBooking(
        { date, start: '13:00', end: '14:00' },
        [original],
        clock,
        original,
      ),
    ).toEqual({
      ok: false,
      issue: { code: 'BOOKING_ALREADY_STARTED' },
    })
  })
})

describe('past time', () => {
  it('rejects a past date even when the time is later than the room clock', () => {
    expect(
      validateBooking(
        { ...draft, date: '2026-02-16', start: '15:00', end: '16:00' },
        [],
        clock,
      ),
    ).toEqual({
      ok: false,
      issue: { code: 'START_IN_PAST', field: 'date' },
    })
  })

  it('rejects an earlier minute on the same day', () => {
    const booking = { ...draft, date: clock.date, start: '09:59' }
    expect(validateBooking(booking, [], clock)).toEqual({
      ok: false,
      issue: { code: 'START_IN_PAST', field: 'start' },
    })
  })

  it('allows a new booking exactly at the start of the current minute', () => {
    const booking = { ...draft, date: clock.date }
    expect(validateBooking(booking, [], clock)).toEqual({ ok: true, booking })
  })

  it.each([1, 30_000])(
    'rejects the current minute after %d ms have passed',
    (elapsed) => {
      const booking = { ...draft, date: clock.date }
      const later = {
        ...clock,
        millisecondsSinceMidnight: clock.millisecondsSinceMidnight + elapsed,
      }
      expect(validateBooking(booking, [], later)).toEqual({
        ok: false,
        issue: { code: 'START_IN_PAST', field: 'start' },
      })
    },
  )

  it('allows an earlier wall-clock time on a future date', () => {
    const booking = { ...draft, start: '09:00', end: '09:30' }
    expect(validateBooking(booking, [], clock)).toEqual({ ok: true, booking })
  })
})
