import { HttpResponse, http } from 'msw'
import { BOOKINGS_PATH } from '../features/bookings/api/contract'
import type { BookingApiErrorBody } from '../features/bookings/api/contract'
import type { Booking, RoomClock } from '../features/bookings/domain/booking'
import { isLocalDate } from '../features/bookings/domain/time'
import { validateBooking } from '../features/bookings/domain/validation'
import type { BookingValidationIssue } from '../features/bookings/domain/validation'
import { bookingValidationMessages } from '../features/bookings/domain/validationMessages'
import type { BookingRepository } from './repository'

function apiError(
  status: 400 | 404 | 409 | 422 | 500,
  body: BookingApiErrorBody,
) {
  return HttpResponse.json(body, { status })
}

function validationError(issue: BookingValidationIssue) {
  const { code, field } = issue
  const message = bookingValidationMessages[code]
  if (code === 'BOOKING_CONFLICT') {
    return apiError(409, { code, message })
  }

  const details = {
    message,
    ...(field ? { fieldErrors: { [field]: message } } : {}),
  }
  switch (code) {
    case 'INVALID_INPUT':
    case 'INVALID_DATE':
    case 'INVALID_TIME':
    case 'INVALID_TITLE':
      return apiError(400, { code: 'INVALID_REQUEST', ...details })
    default:
      return apiError(422, { code: 'VALIDATION_FAILED', ...details })
  }
}

function notFound() {
  return apiError(404, {
    code: 'BOOKING_NOT_FOUND',
    message: 'Booking not found.',
  })
}

function handleOperation(operation: () => Response): Response {
  try {
    return operation()
  } catch {
    return apiError(500, {
      code: 'INTERNAL_ERROR',
      message: 'The booking storage could not complete this request.',
    })
  }
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}

function isBookingPatch(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false
  }
  const keys = Object.keys(value)
  return (
    keys.length > 0 &&
    keys.every((key) => key === 'start' || key === 'end' || key === 'title')
  )
}

export function createBookingHandlers(
  repository: BookingRepository,
  getClock: () => RoomClock,
  baseUrl = '',
) {
  const endpoint = `${baseUrl}${BOOKINGS_PATH}`

  return [
    http.get(endpoint, ({ request }) => {
      const dates = new URL(request.url).searchParams.getAll('date')
      const [date] = dates
      if (dates.length !== 1 || !isLocalDate(date)) {
        return validationError({ code: 'INVALID_DATE', field: 'date' })
      }

      return handleOperation(() => {
        const { bookings } = repository.read()
        return HttpResponse.json(
          bookings
            .filter((booking) => booking.date === date)
            .sort((first, second) => first.start.localeCompare(second.start)),
        )
      })
    }),

    http.post(endpoint, async ({ request }) => {
      const input = await readJson(request)
      return handleOperation(() => {
        const current = repository.read()
        const result = validateBooking(input, current.bookings, getClock())
        if (!result.ok) {
          return validationError(result.issue)
        }

        const booking: Booking = { id: crypto.randomUUID(), ...result.booking }
        current.create(booking)
        return HttpResponse.json(booking, { status: 201 })
      })
    }),

    http.patch<{ id: string }>(
      `${endpoint}/:id`,
      async ({ params, request }) => {
        const patch = await readJson(request)
        return handleOperation(() => {
          const current = repository.read()
          const original = current.getById(params.id)
          if (!original) {
            return notFound()
          }
          if (!isBookingPatch(patch)) {
            return apiError(400, {
              code: 'INVALID_REQUEST',
              message:
                'Provide at least one editable field: start, end or title.',
            })
          }

          const candidate = {
            ...original,
            ...patch,
            ...(patch.title === null ? { title: undefined } : {}),
          }
          const result = validateBooking(
            candidate,
            current.bookings,
            getClock(),
            original,
          )
          if (!result.ok) {
            return validationError(result.issue)
          }

          const booking: Booking = { id: original.id, ...result.booking }
          current.update(booking)
          return HttpResponse.json(booking)
        })
      },
    ),

    http.delete<{ id: string }>(`${endpoint}/:id`, ({ params }) =>
      handleOperation(() => {
        const current = repository.read()
        if (!current.getById(params.id)) {
          return notFound()
        }

        current.remove(params.id)
        return new HttpResponse(null, { status: 204 })
      }),
    ),
  ]
}
