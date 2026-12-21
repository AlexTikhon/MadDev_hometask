import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'
import { createBookingHandlers } from '../../../mocks/handlers'
import {
  BOOKINGS_STORAGE_KEY,
  createBookingRepository,
} from '../../../mocks/repository'
import { createTestStorage } from '../../../test/bookingStorage'
import type { BookingInput, RoomClock } from '../domain/booking'
import { createBookingsApi } from './bookingsApi'
import { BOOKINGS_PATH } from './contract'

const origin = 'http://bookings.test'
const endpoint = `${origin}${BOOKINGS_PATH}`
const api = createBookingsApi(origin)
const server = setupServer()
const today = '2026-02-17'
const date = '2026-02-18'
const draft: BookingInput = {
  date,
  start: '10:00',
  end: '11:00',
  title: 'Review',
}
const history = {
  id: 'history',
  date: '2026-02-16',
  start: '13:00',
  end: '14:00',
}

let storage: ReturnType<typeof createTestStorage>
let clock: RoomClock

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  storage = createTestStorage()
  clock = { date: today, millisecondsSinceMidnight: 36_030_000 }
  server.use(
    ...createBookingHandlers(
      createBookingRepository(() => storage),
      () => clock,
      origin,
    ),
  )
})
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function rawPost(body: string) {
  return fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  })
}

describe('GET /api/bookings', () => {
  it('returns 200 with an empty list', async () => {
    const response = await fetch(`${endpoint}?date=${date}`)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual([])
  })

  it('returns only the selected date in chronological order', async () => {
    const late = await api.createBooking({
      ...draft,
      start: '14:00',
      end: '15:00',
    })
    await api.createBooking({ ...draft, date: '2026-02-19' })
    const early = await api.createBooking(draft)

    expect(await api.getBookings(date)).toEqual([early, late])
  })

  it('supports historical dates', async () => {
    storage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify([history]))
    expect(await api.getBookings(history.date)).toEqual([history])
  })

  it.each([
    '',
    '?date=2026-02-30',
    '?date=2026-2-18',
    `?date=${date}&date=${date}`,
  ])('rejects invalid date query %j', async (query) => {
    const response = await fetch(`${endpoint}${query}`)
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({
      code: 'INVALID_REQUEST',
      fieldErrors: { date: expect.any(String) },
    })
  })
})

describe('POST /api/bookings', () => {
  it('returns 201, generates distinct IDs and persists normalized records', async () => {
    const firstResponse = await rawPost(
      JSON.stringify({ ...draft, title: '  Review  ' }),
    )
    expect(firstResponse.status).toBe(201)
    const first = await firstResponse.json()
    const second = await api.createBooking({
      ...draft,
      start: '11:00',
      end: '12:00',
    })
    expect(first).toEqual({ ...draft, id: expect.any(String) })
    expect(second.id).not.toBe(first.id)
    expect(await api.getBookings(date)).toEqual([first, second])
  })

  it.each(['{', 'null', '[]', '{}', JSON.stringify({ ...draft, start: 600 })])(
    'rejects invalid JSON or input %j without writing',
    async (body) => {
      const response = await rawPost(body)
      expect(response.status).toBe(400)
      expect(await response.json()).toMatchObject({ code: 'INVALID_REQUEST' })
      expect(storage.setItem).not.toHaveBeenCalled()
    },
  )

  it.each([
    [{ ...draft, start: '08:59', end: '09:30' }, 'start'],
    [{ ...draft, end: '10:29' }, 'end'],
    [{ ...draft, end: '12:01' }, 'end'],
    [{ ...draft, date: today }, 'start'],
    [{ ...draft, date: history.date }, 'date'],
  ])('reports business validation errors for %j', async (input, field) => {
    await expect(api.createBooking(input)).rejects.toMatchObject({
      kind: 'http',
      status: 422,
      code: 'VALIDATION_FAILED',
      fieldErrors: { [field]: expect.any(String) },
    })
    expect(storage.setItem).not.toHaveBeenCalled()
  })

  it('refreshes a stale schedule after a real conflicting request', async () => {
    expect(await api.getBookings(date)).toEqual([])

    const competingResponse = await rawPost(
      JSON.stringify({ ...draft, title: 'Other client' }),
    )
    expect(competingResponse.status).toBe(201)
    const competingBooking = await competingResponse.json()
    const dataBeforeConflict = storage.getItem(BOOKINGS_STORAGE_KEY)
    storage.setItem.mockClear()

    await expect(api.createBooking(draft)).rejects.toMatchObject({
      kind: 'http',
      status: 409,
      code: 'BOOKING_CONFLICT',
      message: expect.any(String),
    })
    expect(await api.getBookings(date)).toEqual([competingBooking])
    expect(storage.getItem(BOOKINGS_STORAGE_KEY)).toBe(dataBeforeConflict)
    expect(storage.setItem).not.toHaveBeenCalled()
  })
})

describe('PATCH /api/bookings/:id', () => {
  it('updates one field while retaining the other fields and ignoring self overlap', async () => {
    const booking = await api.createBooking(draft)
    const updated = await api.updateBooking(booking.id, { end: '12:00' })
    expect(updated).toEqual({ ...booking, end: '12:00' })
    expect(await api.getBookings(date)).toEqual([updated])
  })

  it('returns 200 when clearing a title explicitly', async () => {
    const booking = await api.createBooking(draft)
    const response = await fetch(`${endpoint}/${booking.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: null }),
    })
    const expected = {
      id: booking.id,
      date,
      start: draft.start,
      end: draft.end,
    }
    expect(response.status).toBe(200)
    expect(await response.json()).toStrictEqual(expected)
    expect(await api.getBookings(date)).toStrictEqual([expected])
  })

  it.each([
    {},
    { date: today },
    { id: 'different' },
    { start: null },
    { title: 42 },
  ])('rejects invalid or immutable patch fields %j', async (patch) => {
    const booking = await api.createBooking(draft)
    const response = await fetch(`${endpoint}/${booking.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code: 'INVALID_REQUEST' })
    expect(await api.getBookings(date)).toEqual([booking])
  })

  it('returns 404 for an unknown ID', async () => {
    await expect(
      api.updateBooking('missing', { title: 'New title' }),
    ).rejects.toMatchObject({
      status: 404,
      code: 'BOOKING_NOT_FOUND',
    })
  })

  it('rejects a conflicting edit without changing either record', async () => {
    const first = await api.createBooking(draft)
    const second = await api.createBooking({
      ...draft,
      start: '11:00',
      end: '12:00',
    })
    const before = storage.getItem(BOOKINGS_STORAGE_KEY)

    await expect(
      api.updateBooking(first.id, { end: '11:30' }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'BOOKING_CONFLICT',
    })
    expect(await api.getBookings(date)).toEqual([first, second])
    expect(storage.getItem(BOOKINGS_STORAGE_KEY)).toBe(before)
  })

  it('rejects an edit when the original has started even if the new start is in the future', async () => {
    const booking = await api.createBooking(draft)
    clock = { date, millisecondsSinceMidnight: 36_000_000 }
    await expect(
      api.updateBooking(booking.id, { start: '11:00', end: '12:00' }),
    ).rejects.toMatchObject({
      status: 422,
      code: 'VALIDATION_FAILED',
      message: expect.stringContaining('already started'),
    })
    expect(await api.getBookings(date)).toEqual([booking])
  })
})

describe('DELETE /api/bookings/:id', () => {
  it('deletes a historical booking and returns an empty 204 response', async () => {
    storage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify([history]))
    const response = await fetch(`${endpoint}/${history.id}`, {
      method: 'DELETE',
    })
    expect(response.status).toBe(204)
    expect(await response.text()).toBe('')
    expect(await api.getBookings(history.date)).toEqual([])
  })

  it('resolves without a body on deletion and rejects a repeat request with 404', async () => {
    const booking = await api.createBooking(draft)
    await expect(api.deleteBooking(booking.id)).resolves.toBeUndefined()
    await expect(api.deleteBooking(booking.id)).rejects.toMatchObject({
      status: 404,
      code: 'BOOKING_NOT_FOUND',
    })
  })
})

describe('storage failures', () => {
  it('returns 500 on a failed write and keeps the stored state', async () => {
    const booking = await api.createBooking(draft)
    storage.setItem.mockImplementationOnce(() => {
      throw new Error('Storage quota reached.')
    })

    await expect(
      api.updateBooking(booking.id, { title: 'Unsaved' }),
    ).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
    })
    expect(await api.getBookings(date)).toEqual([booking])
  })

  it('returns 500 on corrupt storage without replacing it', async () => {
    storage.setItem(BOOKINGS_STORAGE_KEY, '{ corrupt')
    await expect(api.createBooking(draft)).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
    })
    expect(storage.getItem(BOOKINGS_STORAGE_KEY)).toBe('{ corrupt')
  })
})

describe('HTTP client transport and response handling', () => {
  it('preserves a non-JSON HTTP error status', async () => {
    server.use(
      http.get(endpoint, () =>
        HttpResponse.text('Bad Gateway', { status: 502 }),
      ),
    )
    await expect(api.getBookings(date)).rejects.toMatchObject({
      kind: 'http',
      status: 502,
      code: 'HTTP_ERROR',
    })
  })

  it('rejects malformed success payloads', async () => {
    server.use(
      http.get(endpoint, () => HttpResponse.json([{ ...draft, id: 1 }])),
    )
    await expect(api.getBookings(date)).rejects.toMatchObject({
      kind: 'invalid_response',
      status: 200,
      code: 'INVALID_RESPONSE',
    })
  })

  it('rejects invalid JSON in a successful response', async () => {
    server.use(http.get(endpoint, () => HttpResponse.text('{')))
    await expect(api.getBookings(date)).rejects.toMatchObject({
      kind: 'invalid_response',
      status: 200,
      code: 'INVALID_RESPONSE',
    })
  })

  it('classifies a fetch failure as a network error', async () => {
    server.use(http.get(endpoint, () => HttpResponse.error()))
    await expect(api.getBookings(date)).rejects.toMatchObject({
      kind: 'network',
      code: 'NETWORK_ERROR',
    })
  })

  it('forwards AbortSignal without wrapping cancellation as a network error', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(
      api.getBookings(date, controller.signal),
    ).rejects.toMatchObject({
      name: 'AbortError',
    })
  })
})
