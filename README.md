# Meeting Room Booking

**Live Demo:** [https://mad-dev-hometask.vercel.app/](https://mad-dev-hometask.vercel.app/)

The app is hosted on Vercel. The GitHub integration automatically deploys the `main` branch to production.

## Project Overview

This single-room booking app lets users find and reserve time in a daily schedule. It handles overlapping reservations, stale schedules, and failed updates through a mock REST API that runs in the browser.

## Features

- Daily timeline with date navigation and direct date selection.
- Booking creation, editing, and deletion with confirmation.
- Availability that updates with the `Europe/Warsaw` room clock.
- Client and API validation of booking rules.
- Conflict recovery that preserves the user's form values.
- Reservations that persist across page reloads.
- Responsive layouts, keyboard navigation, and form errors associated with their fields.

## Technology Stack

| Technology                                | Role                                                                                                                                                              |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React 19, TypeScript, Vite                | A typed, client-rendered application with a static build. React and Vite fit the single-screen scope and the absence of server rendering or routing requirements. |
| TanStack Query                            | Per-date caching, request cancellation, and refresh after mutations. React state owns the form draft and other UI state.                                          |
| MSW                                       | A browser-based mock REST API that exercises the real Fetch client and makes server validation and conflicts reproducible.                                        |
| Tailwind CSS                              | Responsive styling and visible interaction states.                                                                                                                |
| Vitest, React Testing Library, Playwright | Domain and API checks, React integration tests, and Chromium tests against the production build.                                                                  |
| GitHub Actions                            | Automated checks on pushes to `main` and pull requests targeting it.                                                                                              |

## Screenshots

**Desktop**

![Desktop schedule with available and occupied intervals and the new-booking form](docs/screenshots/phase-4-desktop.png)

**Mobile**

![Mobile schedule and booking form in a single column](docs/screenshots/phase-4-mobile.png)

## Getting Started

Use Node.js 24 LTS to match CI. Node.js 22.13 or later within the 22.x line is also supported.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Use the following commands to verify the built app locally.

```sh
npm run build
npm run preview
```

## Architecture

```text
React UI
  ↓
TanStack Query
  ↓
Booking API client
  ↓
Fetch-based HTTP client
  ↓
MSW handlers
  ├─ Domain validation
  └─ Mock repository → localStorage
```

The domain implements calendar arithmetic, time windows, overlap checks, and availability as pure TypeScript functions. React renders the schedule and manages navigation, dialogs, and drafts. TanStack Query owns the schedule cache keyed by `['bookings', date]`. The API layer owns HTTP requests, response decoding, and typed errors. MSW validates writes against the current repository snapshot, and the repository alone accesses browser storage.

```text
src/
  app/                 Application and QueryClient
  features/bookings/   Domain, API, queries, UI, and their tests
  mocks/               MSW handlers and browser storage
  shared/              Fetch client
e2e/                   Playwright scenarios
docs/screenshots/      Desktop and mobile screenshots
.github/workflows/     Continuous integration
```

## Business Rules

- The working day runs from 09:00 to 18:00 in the room's time zone.
- The end time must follow the start time. A booking can last 30–120 minutes, inclusive.
- Bookings on the same day cannot overlap. Adjacent bookings can share an end and start boundary.
- A new booking cannot start in the past.
- An edit excludes the current booking from overlap checks. Only future bookings can be edited.

## API Contract

| Method | Endpoint                        | Purpose                                 |
| ------ | ------------------------------- | --------------------------------------- |
| GET    | `/api/bookings?date=YYYY-MM-DD` | Get daily bookings sorted by start time |
| POST   | `/api/bookings`                 | Create booking                          |
| PATCH  | `/api/bookings/:id`             | Update the time or title                |
| DELETE | `/api/bookings/:id`             | Delete booking                          |

GET and PATCH return `200`, POST returns `201`, and DELETE returns `204` with an empty body. Error responses include a machine-readable code, a message, and field errors when applicable.

| Status | Meaning                                                |
| ------ | ------------------------------------------------------ |
| `400`  | Invalid request JSON, parameters, or fields            |
| `404`  | Booking no longer exists                               |
| `409`  | The requested interval overlaps another booking        |
| `422`  | A booking rule was violated                            |
| `500`  | The mock infrastructure could not complete the request |

The following request creates a booking if the selected future interval is free.

```http
POST /api/bookings
Content-Type: application/json

{"date":"2099-12-29","start":"10:00","end":"10:30","title":"Design review"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id":"d9313728-f5d4-4689-a792-9a05f8eed591","date":"2099-12-29","start":"10:00","end":"10:30","title":"Design review"}
```

## Conflict Handling

The client loads a free interval, then a second request reserves it before the user submits. The mock API checks the latest schedule and returns `409 BOOKING_CONFLICT`. React keeps the editor open with its local draft. TanStack Query invalidates and refreshes the affected day's cache, so the timeline shows the new reservation and the user can choose another interval. If refreshing fails, **Retry schedule** retries the GET.

The focused Playwright scenario runs with this command after Chromium installation.

```sh
npm run test:e2e -- --grep "real MSW conflict"
```

The test submits the competing reservation using browser Fetch through the same Service Worker and repository.

## Mock API Configuration

The checked-in `.env` enables MSW in local development and in the built demo. The worker starts before React mounts. The mock repository starts with an empty schedule and persists bookings under `meeting-room-booking:v1` in `localStorage`.

| Variable               | Behavior                                                                                                                          |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_ENABLE_MOCK_API` | Defaults to `true` in this repository. Set it to `false` to connect a real API.                                                   |
| `VITE_API_BASE_URL`    | Defaults to the current origin. Set it to the API's base URL when serving the API separately. The client appends `/api/bookings`. |

Set overrides in `.env.local` or the build environment. Rebuild for a production change to take effect. Vite exposes these settings to the browser. Mock persistence is scoped to the browser profile and origin, and the mock API provides no atomic concurrency guarantees across clients or tabs.

## Testing

| Suite                           | Tests |
| ------------------------------- | ----: |
| Domain unit                     |    88 |
| Repository                      |    12 |
| API integration and HTTP client |    38 |
| React integration               |    22 |
| Playwright Chromium E2E         |     4 |

```sh
npm test
npm run test:watch
npx playwright install chromium
npm run test:e2e
```

Vitest runs the unit and integration suites. React tests use isolated query caches, the shared MSW handlers, and a fixed room clock. Playwright builds the app and runs it against Vite production preview in isolated Chromium contexts. The browser scenarios cover the booking lifecycle with reload, conflict recovery, mobile use, and keyboard focus.

## Continuous Integration

The [CI workflow](.github/workflows/ci.yml) runs on pushes to `main`, pull requests targeting `main`, and manual dispatches. It uses a GitHub-hosted Ubuntu runner with Node.js 24 and the npm download cache. It installs the lockfile with `npm ci`, then runs ESLint, Prettier, TypeScript, and Vitest. The Playwright stage installs Chromium with its system dependencies, requires a successful production build, and runs the browser tests against production preview. It uploads traces for failed browser tests.

## Assumptions & Limitations

- The room uses `Europe/Warsaw` and minute-precision inputs. The working window applies to every calendar day, including weekends and holidays.
- A booking's date is fixed when editing. Edits are allowed only before the booking starts. Past bookings remain viewable and can be deleted after confirmation.
- Missing titles display as `Reserved`. Reservations persist in the mock browser storage across reloads.
- The demo uses a browser mock, with real backend hosting, a database, authentication, and cross-client atomicity outside its scope.
- Browser verification covers Chromium at desktop and mobile viewport sizes. Cross-browser and dedicated screen-reader testing are outside this review's scope.

## Development Time

Approximately **3 hours** in total, including planning, implementation, testing, code review, and developer validation. The estimate is for the combined work. Separate times by activity are unavailable.

## AI-Assisted Development

OpenAI Codex assisted with requirements analysis, architecture discussions, implementation, test generation, and code review. The development conversation is prepared separately for submission.
