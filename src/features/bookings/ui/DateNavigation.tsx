import type { LocalDate } from '../domain/booking'
import { isLocalDate, shiftCalendarDate } from '../domain/time'
import { formatDate } from './format'

interface DateNavigationProps {
  date: LocalDate
  today: LocalDate
  disabled: boolean
  onChange: (date: LocalDate | null) => void
}

export function DateNavigation({
  date,
  today,
  disabled,
  onChange,
}: DateNavigationProps) {
  const previous = shiftCalendarDate(date, -1)
  const next = shiftCalendarDate(date, 1)

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[2rem] leading-tight font-bold tracking-tight sm:text-[2.5rem]">
          Room schedule
        </h1>
        <p className="mt-1.5 text-sm font-medium text-muted sm:text-base">
          <time dateTime={date}>{formatDate(date)}</time>
          {date === today && (
            <span className="ml-2 inline-block rounded-md bg-tint px-2 py-0.5 text-xs font-semibold text-accent">
              Today
            </span>
          )}
        </p>
      </div>
      <div
        role="group"
        aria-label="Schedule date"
        className="flex min-w-0 flex-wrap items-center gap-1 min-[360px]:gap-2"
      >
        <button
          type="button"
          className="button-neutral px-2 min-[360px]:px-3.5"
          disabled={disabled}
          onClick={() => onChange(null)}
        >
          Today
        </button>
        <button
          type="button"
          className="button-neutral size-11 px-0!"
          aria-label="Previous day"
          disabled={disabled || previous === date}
          onClick={() => onChange(previous)}
        >
          <span
            aria-hidden="true"
            className="text-2xl leading-none font-normal"
          >
            ‹
          </span>
        </button>
        <label className="min-w-[7.5rem] flex-1 sm:flex-none">
          <span className="sr-only">Choose date</span>
          <input
            type="date"
            className="field px-2 min-[360px]:px-3 sm:w-37"
            min="0001-01-01"
            max="9999-12-31"
            value={date}
            disabled={disabled}
            onChange={(event) => {
              const nextDate = event.currentTarget.value
              if (isLocalDate(nextDate)) onChange(nextDate)
            }}
          />
        </label>
        <button
          type="button"
          className="button-neutral size-11 px-0!"
          aria-label="Next day"
          disabled={disabled || next === date}
          onClick={() => onChange(next)}
        >
          <span
            aria-hidden="true"
            className="text-2xl leading-none font-normal"
          >
            ›
          </span>
        </button>
      </div>
    </div>
  )
}
