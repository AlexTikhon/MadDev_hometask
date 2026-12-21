import type { BookingValidationIssue } from './validation'

export const bookingValidationMessages: Record<
  BookingValidationIssue['code'],
  string
> = {
  INVALID_INPUT: 'A JSON booking object is required.',
  INVALID_DATE: 'Enter a valid calendar date in YYYY-MM-DD format.',
  INVALID_TIME: 'Enter a valid time in HH:mm format.',
  INVALID_TITLE: 'Enter the title as text.',
  DATE_CHANGE_NOT_ALLOWED: 'The date of an existing booking cannot be changed.',
  BOOKING_ALREADY_STARTED:
    'This booking has already started and cannot be edited.',
  END_NOT_AFTER_START: 'The end time must be after the start time.',
  OUTSIDE_WORKING_HOURS: 'Choose a time within working hours.',
  DURATION_TOO_SHORT: 'The booking is shorter than the minimum duration.',
  DURATION_TOO_LONG: 'The booking is longer than the maximum duration.',
  START_IN_PAST: 'Choose a start time that has not passed.',
  BOOKING_CONFLICT:
    'This time is no longer available. Choose another interval.',
}
