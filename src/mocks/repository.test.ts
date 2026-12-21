import { describe, expect, it } from 'vitest'
import { createTestStorage } from '../test/bookingStorage'
import { BOOKINGS_STORAGE_KEY, createBookingRepository } from './repository'

const booking = { id: 'one', date: '2026-02-18', start: '10:00', end: '11:00' }

describe('mock booking repository', () => {
  it('starts empty without writing a storage entry', () => {
    const storage = createTestStorage()
    expect(createBookingRepository(() => storage).read().bookings).toEqual([])
    expect(storage.setItem).not.toHaveBeenCalled()
  })

  it('reads current data across instances and persists create, update and delete', () => {
    const storage = createTestStorage()
    const first = createBookingRepository(() => storage)
    first.read().create(booking)

    const second = createBookingRepository(() => storage)
    expect(second.read().getById(booking.id)).toEqual(booking)

    const revised = { ...booking, title: 'Review' }
    second.read().update(revised)
    expect(first.read().bookings).toEqual([revised])

    second.read().remove(booking.id)
    expect(first.read().bookings).toEqual([])
  })

  it.each([
    ['broken JSON', '{'],
    ['unexpected root', '{}'],
    ['invalid booking', JSON.stringify([{ ...booking, date: '2026-02-30' }])],
    ['duplicate IDs', JSON.stringify([booking, booking])],
  ])('preserves %s for inspection', (_label, raw) => {
    const storage = createTestStorage()
    storage.setItem(BOOKINGS_STORAGE_KEY, raw)
    storage.setItem.mockClear()

    expect(() => createBookingRepository(() => storage).read()).toThrow(
      'Stored bookings',
    )
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(storage.getItem(BOOKINGS_STORAGE_KEY)).toBe(raw)
  })

  it.each([
    { bookings: [{ ...booking, start: '08:59' }] },
    { bookings: [{ ...booking, end: '10:29' }] },
    {
      bookings: [
        booking,
        { ...booking, id: 'two', start: '10:30', end: '11:30' },
      ],
    },
  ])(
    'rejects invalid stored schedules without rewriting them',
    ({ bookings }) => {
      const storage = createTestStorage()
      const raw = JSON.stringify(bookings)
      storage.setItem(BOOKINGS_STORAGE_KEY, raw)
      storage.setItem.mockClear()

      expect(() => createBookingRepository(() => storage).read()).toThrow(
        'violate schedule rules',
      )
      expect(storage.setItem).not.toHaveBeenCalled()
      expect(storage.getItem(BOOKINGS_STORAGE_KEY)).toBe(raw)
    },
  )

  it('accepts valid historical bookings that touch at their boundaries', () => {
    const storage = createTestStorage()
    const first = { ...booking, date: '1999-12-31' }
    const second = { ...first, id: 'two', start: '11:00', end: '12:00' }
    storage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify([second, first]))
    expect(createBookingRepository(() => storage).read().bookings).toEqual([
      second,
      first,
    ])
  })

  it('surfaces missing storage and errors when accessing storage', () => {
    expect(() => createBookingRepository(() => undefined).read()).toThrow(
      'unavailable',
    )

    const storage = createTestStorage()
    storage.getItem.mockImplementationOnce(() => {
      throw new Error('Storage access denied.')
    })
    expect(() => createBookingRepository(() => storage).read()).toThrow(
      'Storage access denied.',
    )
  })

  it('surfaces failed writes and keeps the previous value readable', () => {
    const storage = createTestStorage()
    const repository = createBookingRepository(() => storage)
    repository.read().create(booking)
    storage.setItem.mockImplementationOnce(() => {
      throw new Error('Storage quota reached.')
    })

    expect(() => repository.read().remove(booking.id)).toThrow(
      'Storage quota reached.',
    )
    expect(repository.read().bookings).toEqual([booking])
  })
})
