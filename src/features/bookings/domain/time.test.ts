import { describe, expect, it } from 'vitest'
import {
  getRoomClock,
  isLocalDate,
  isLocalTime,
  shiftCalendarDate,
  toLocalTime,
  toMinutes,
} from './time'

describe('calendar dates', () => {
  it.each(['2026-01-31', '2024-02-29', '2000-02-29', '0099-01-02'])(
    'accepts %s',
    (date) => {
      expect(isLocalDate(date)).toBe(true)
    },
  )

  it.each([
    '2026-1-01',
    '2026-01-01\n',
    '2026-01-01T00:00:00Z',
    '0000-01-01',
    '2026-00-01',
    '2026-13-01',
    '2026-01-00',
    '2026-04-31',
    '2026-02-29',
    '1900-02-29',
  ])('rejects %j', (date) => {
    expect(isLocalDate(date)).toBe(false)
  })
})

describe('calendar navigation', () => {
  it.each([
    ['2027-01-01', -1, '2026-12-31'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-03-01', -1, '2028-02-29'],
    ['2028-02-29', 1, '2028-03-01'],
    ['0001-01-01', -1, '0001-01-01'],
    ['9999-12-31', 1, '9999-12-31'],
  ] as const)('shifts %s by %i day', (date, offset, expected) => {
    expect(shiftCalendarDate(date, offset)).toBe(expected)
  })
})

describe('wall-clock times', () => {
  it.each(['9:00', '09:00\n', '09:00:00', '24:00', '00:60', '-1:00'])(
    'rejects %j',
    (time) => {
      expect(isLocalTime(time)).toBe(false)
    },
  )

  it.each([
    ['00:00', 0],
    ['09:05', 545],
    ['18:00', 1080],
    ['23:59', 1439],
  ])('converts %s to %d minutes and back', (time, minutes) => {
    expect(isLocalTime(time)).toBe(true)
    expect(toMinutes(time)).toBe(minutes)
    expect(toLocalTime(minutes)).toBe(time)
  })

  it.each([-1, 0.1, 1440, Number.NaN])(
    'rejects invalid minute values (%s)',
    (minutes) => {
      expect(() => toLocalTime(minutes)).toThrow(RangeError)
    },
  )

  it('rejects invalid time passed directly to the converter', () => {
    expect(() => toMinutes('24:00')).toThrow(RangeError)
  })
})

describe('Warsaw room clock', () => {
  it.each([
    ['2026-02-17T09:00:30.250Z', '2026-02-17', 36_030_250],
    ['2026-02-17T22:59:59.999Z', '2026-02-17', 86_399_999],
    ['2026-02-17T23:00:00.000Z', '2026-02-18', 0],
    ['2026-07-14T22:00:00.000Z', '2026-07-15', 0],
    ['2026-03-29T00:59:59.000Z', '2026-03-29', 7_199_000],
    ['2026-03-29T01:00:00.000Z', '2026-03-29', 10_800_000],
  ])(
    'converts %s to %s at %i ms',
    (instant, date, millisecondsSinceMidnight) => {
      expect(getRoomClock(new Date(instant))).toEqual({
        date,
        millisecondsSinceMidnight,
      })
    },
  )
})
