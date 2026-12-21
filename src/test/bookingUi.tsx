import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest'
import { BOOKINGS_PATH } from '../features/bookings/api/contract'
import type { Booking } from '../features/bookings/domain/booking'
import { getRoomClock } from '../features/bookings/domain/time'
import { BookingPage } from '../features/bookings/ui/BookingPage'
import { createBookingHandlers } from '../mocks/handlers'
import {
  BOOKINGS_STORAGE_KEY,
  createBookingRepository,
} from '../mocks/repository'
import { createTestStorage } from './bookingStorage'

export const TODAY = '2027-01-03'
export const TOMORROW = '2027-01-04'
const origin = window.location.origin
export const bookingsUrl = `${origin}${BOOKINGS_PATH}`
export const server = setupServer()
export const requests: Request[] = []
export const responses: { method: string; status: number }[] = []

let client: QueryClient
let storage: ReturnType<typeof createTestStorage>

beforeAll(() => {
  // jsdom does not implement native dialog modality. Actual focus trapping and Escape are browser-tested.
  if (!HTMLDialogElement.prototype.showModal) {
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: {
        configurable: true,
        value(this: HTMLDialogElement) {
          this.open = true
        },
      },
      close: {
        configurable: true,
        value(this: HTMLDialogElement) {
          this.open = false
        },
      },
    })
  }
  server.events.on('request:start', ({ request }) => requests.push(request))
  server.events.on('response:mocked', ({ request, response }) =>
    responses.push({ method: request.method, status: response.status }),
  )
  server.listen({ onUnhandledRequest: 'error' })
})

beforeEach(() => {
  vi.setSystemTime(new Date('2027-01-03T07:00:00.500Z'))
  storage = createTestStorage()
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 20_000 },
      mutations: { retry: false },
    },
  })
  requests.length = 0
  responses.length = 0
  server.use(
    ...createBookingHandlers(
      createBookingRepository(() => storage),
      () => getRoomClock(new Date()),
      origin,
    ),
  )
})

afterEach(() => {
  cleanup()
  client.clear()
  server.resetHandlers()
  vi.useRealTimers()
})

afterAll(() => server.close())

export function seedBookings(...bookings: Booking[]) {
  storage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify(bookings))
}

export function renderBookingPage() {
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={client}>
      <BookingPage />
    </QueryClientProvider>,
  )
  return user
}

export function timeline() {
  return screen.findByRole('list', { name: 'Daily timeline' }).then(within)
}

export function editor(name: 'New booking' | 'Edit booking' = 'New booking') {
  return within(screen.getByRole('region', { name }))
}

export async function fillTime(
  user: ReturnType<typeof userEvent.setup>,
  input: HTMLElement,
  value: string,
) {
  await user.clear(input)
  await user.type(input, value)
}

export function deferred() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}
