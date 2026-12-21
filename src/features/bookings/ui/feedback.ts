import { HttpError } from '../../../shared/http'
import type { BookingInput } from '../domain/booking'
import type { BookingValidationIssue } from '../domain/validation'
import { bookingValidationMessages } from '../domain/validationMessages'

export interface BookingFeedback {
  message: string
  fieldErrors?: Partial<Record<keyof BookingInput, string>>
  missing?: boolean
}

export function bookingFeedback({
  code,
  field,
}: BookingValidationIssue): BookingFeedback {
  const message = bookingValidationMessages[code]
  return field ? { message, fieldErrors: { [field]: message } } : { message }
}

export function requestFeedback(error: unknown): BookingFeedback {
  if (!(error instanceof HttpError)) {
    return { message: 'The request could not be completed.' }
  }
  if (error.kind === 'network') {
    return {
      message: 'Could not reach the booking service. Check your connection.',
    }
  }
  if (error.kind === 'invalid_response') {
    return { message: 'The booking service sent an unexpected response.' }
  }
  if (error.status === 404) {
    return { message: 'This booking no longer exists.', missing: true }
  }
  if (error.status === 409) {
    return bookingFeedback({ code: 'BOOKING_CONFLICT' })
  }

  return {
    message: error.message,
    ...(error.fieldErrors && { fieldErrors: error.fieldErrors }),
  }
}
