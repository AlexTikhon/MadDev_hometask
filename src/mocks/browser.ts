import { setupWorker } from 'msw/browser'
import { getRoomClock } from '../features/bookings/domain/time'
import { createBookingHandlers } from './handlers'
import { createBookingRepository } from './repository'

const repository = createBookingRepository(() => window.localStorage)
const worker = setupWorker(
  ...createBookingHandlers(repository, () => getRoomClock(new Date())),
)

export async function startMockApi(): Promise<void> {
  await worker.start({
    onUnhandledRequest: 'bypass',
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
  })
}
