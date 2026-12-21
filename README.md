# Meeting Room Booking

The React and Vite scaffold and the booking domain are ready. The booking screen and mock API are planned for later phases.

## Local development

Use Node.js 22.13+ on the 22.x line, or Node.js 24.x.

```sh
npm ci
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
```

## Assumptions

- The room uses `Europe/Warsaw` regardless of the user's browser time zone. The booking screen will display the room's time zone.
- Bookings use whole-minute time inputs. The 09:00–18:00 window applies every day, including weekends and holidays. Past dates remain viewable, and there is no product-specific booking horizon.
- Editing preserves the booking date and is allowed only before the original booking starts. Bookings can be deleted at any time after user confirmation.
- Titles are optional and trimmed. The booking screen will display `Reserved` when the title is absent.
- The mock repository will start empty and persist bookings in `localStorage` across reloads. It will provide no cross-tab synchronization or atomic concurrency guarantees.
