import { describe, expect, it } from 'vitest'
import { getAvailableIntervals } from './availability'
import type { Booking, RoomClock } from './booking'

const date = '2026-02-18'
const clock: RoomClock = {
  date: '2026-02-17',
  millisecondsSinceMidnight: 36_030_000,
}

function booking(start: string, end: string, bookingDate = date): Booking {
  return { id: `${bookingDate}-${start}`, date: bookingDate, start, end }
}

describe('daily availability', () => {
  it('returns the full workday when it is empty', () => {
    expect(getAvailableIntervals(date, [], clock)).toEqual([
      { start: 540, end: 1080 },
    ])
  })

  it('returns no gaps when consecutive bookings occupy the whole workday', () => {
    const bookings = [
      booking('09:00', '11:00'),
      booking('11:00', '13:00'),
      booking('13:00', '15:00'),
      booking('15:00', '17:00'),
      booking('17:00', '18:00'),
    ]
    expect(getAvailableIntervals(date, bookings, clock)).toEqual([])
  })

  it('finds gaps around unsorted bookings and ignores bookings on other dates', () => {
    const bookings = [
      booking('13:00', '14:00'),
      booking('15:30', '16:00', '2026-02-19'),
      booking('10:00', '11:00'),
    ]
    expect(getAvailableIntervals(date, bookings, clock)).toEqual([
      { start: 540, end: 600 },
      { start: 660, end: 780 },
      { start: 840, end: 1080 },
    ])
    expect(bookings[0].start).toBe('13:00')
  })

  it('omits a 29-minute gap and keeps a 30-minute gap between occupied blocks', () => {
    const bookings = [
      booking('09:00', '10:00'),
      booking('10:29', '11:00'),
      booking('11:00', '12:00'),
      booking('12:30', '13:00'),
    ]
    expect(getAvailableIntervals(date, bookings, clock)).toEqual([
      { start: 720, end: 750 },
      { start: 780, end: 1080 },
    ])
  })

  it('excludes yesterday and starts today at the next whole minute when necessary', () => {
    expect(getAvailableIntervals('2026-02-16', [], clock)).toEqual([])
    expect(getAvailableIntervals(clock.date, [], clock)).toEqual([
      { start: 601, end: 1080 },
    ])
  })

  it('skips the rest of an ongoing booking', () => {
    const bookings = [
      booking('09:30', '10:15', clock.date),
      booking('10:45', '11:15', clock.date),
    ]
    expect(getAvailableIntervals(clock.date, bookings, clock)).toEqual([
      { start: 615, end: 645 },
      { start: 675, end: 1080 },
    ])
  })

  it('rounds the current time before checking whether a gap fits a booking', () => {
    const bookings = [booking('10:30', '11:00', clock.date)]
    expect(getAvailableIntervals(clock.date, bookings, clock)).toEqual([
      { start: 660, end: 1080 },
    ])
  })

  it('returns no availability when fewer than 30 minutes remain before closing', () => {
    const lateClock = { ...clock, millisecondsSinceMidnight: 63_000_001 }
    expect(getAvailableIntervals(clock.date, [], lateClock)).toEqual([])
  })
})
