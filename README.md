# Meeting Room Booking

A single-room booking app with a daily schedule, minute-precision reservations, and a mock REST API. Browse any date, reserve an available interval, or edit and delete existing bookings.

## Local development

Use Node.js 22.13+ on the 22.x line, or Node.js 24.x.

```sh
npm ci
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm run preview
```

## Mock API

The checked-in `.env` enables MSW in local development and in the production demo build. The worker starts before React mounts. Use `npm run build` followed by `npm run preview` to exercise the production configuration locally.

To connect a real backend, set `VITE_ENABLE_MOCK_API=false` before building. The client uses same-origin `/api/bookings` by default. Set `VITE_API_BASE_URL` to the backend origin if the API is served on another origin. Rebuild after changing these values.

The mock repository reads bookings from `meeting-room-booking:v1` in browser storage. A missing entry starts an empty schedule. Invalid stored data and storage access or write failures return HTTP 500 and preserve the existing value. A stale schedule can produce HTTP 409 when a later request has already reserved the interval.

## Testing

Run `npm test` for domain, repository, HTTP and React integration tests. Run `npm run test:watch` during development. The React tests use isolated query caches and the shared MSW handlers with a fixed room clock.

```sh
npx playwright install chromium
npm run test:e2e
```

Playwright builds the app and runs it against Vite production preview. Its isolated Chromium contexts use the demo's browser MSW worker. The browser suite covers the booking lifecycle with reload, conflict recovery, mobile usage, and keyboard focus.

## Booking screen

TanStack Query caches each day's schedule with the key `['bookings', date]`. Successful writes and booking conflicts refresh the affected day. The editor keeps its draft while the schedule updates. If that refresh fails, retry the schedule from the timeline.

The schedule shows room time in `Europe/Warsaw`. It distinguishes bookable intervals, gaps shorter than the minimum duration, existing reservations, and past time.

## Assumptions

- The room uses `Europe/Warsaw` regardless of the user's browser time zone.
- Bookings use whole-minute time inputs. The 09:00–18:00 window applies every day, including weekends and holidays. Past dates remain viewable, and there is no product-specific booking horizon.
- Editing preserves the booking date and is allowed only before the original booking starts. Bookings can be deleted at any time after user confirmation.
- Titles are optional and trimmed. The booking screen displays `Reserved` when the title is absent.
- The mock repository starts empty and persists bookings in `localStorage` across reloads. It provides no cross-tab synchronization or atomic concurrency guarantees.
