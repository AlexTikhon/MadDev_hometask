import type { LocalDate } from '../domain/booking'

const dateLabel = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'full',
  timeZone: 'UTC',
})

export function formatDate(date: LocalDate): string {
  return dateLabel.format(new Date(`${date}T00:00:00Z`))
}
