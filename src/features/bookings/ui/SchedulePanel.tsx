import type { UseQueryResult } from '@tanstack/react-query'
import type { ComponentProps, RefObject } from 'react'
import { WORK_DAY } from '../domain/booking'
import type { Booking } from '../domain/booking'
import { toLocalTime } from '../domain/time'
import { DayTimeline } from './DayTimeline'
import { requestFeedback } from './feedback'

interface SchedulePanelProps extends Omit<
  ComponentProps<typeof DayTimeline>,
  'bookings'
> {
  schedule: UseQueryResult<Booking[]>
  heading: RefObject<HTMLHeadingElement | null>
  notice: string
}

export function SchedulePanel({
  schedule,
  heading,
  notice,
  ...timeline
}: SchedulePanelProps) {
  const { data, isFetching, isError } = schedule
  const range = `${toLocalTime(WORK_DAY.start)}–${toLocalTime(WORK_DAY.end)}`

  return (
    <section className="panel" aria-labelledby="daily-timeline-heading">
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-5 py-5 sm:px-6">
        <div>
          <h2
            id="daily-timeline-heading"
            ref={heading}
            tabIndex={-1}
            className="text-xl font-bold tracking-tight"
          >
            Daily timeline
          </h2>
          <p className="mt-1 text-sm text-muted">
            Working hours{' '}
            <span className="font-semibold tabular-nums">{range}</span>
          </p>
        </div>
        {data !== undefined && (
          <p className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-muted">
            {data.length === 0
              ? 'No bookings'
              : `${data.length} ${data.length === 1 ? 'booking' : 'bookings'}`}
          </p>
        )}
      </header>
      <div className="space-y-4 p-4 sm:p-6">
        <p
          role="status"
          className={
            notice
              ? 'rounded-lg border border-indigo-200 bg-tint px-3 py-2.5 text-sm font-medium text-accent'
              : 'sr-only'
          }
        >
          {notice}
        </p>
        {isError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3">
            <div
              role="alert"
              className="min-w-0 text-sm leading-5 text-rose-800"
            >
              <p className="font-semibold">
                {data === undefined
                  ? 'Could not load the schedule'
                  : 'Could not refresh the schedule'}
              </p>
              <p className="mt-0.5">
                {requestFeedback(schedule.error).message}
                {data !== undefined &&
                  ' The displayed schedule may be out of date.'}
              </p>
            </div>
            <button
              type="button"
              className="button-neutral"
              disabled={isFetching}
              onClick={() => void schedule.refetch()}
            >
              {isFetching ? 'Retrying…' : 'Retry schedule'}
            </button>
          </div>
        )}
        {data === undefined && !isError && (
          <div role="status" className="space-y-3">
            <p className="text-sm font-medium text-muted">Loading schedule…</p>
            <div
              aria-hidden="true"
              className="h-16 rounded-xl border border-line bg-slate-50"
            />
            <div
              aria-hidden="true"
              className="h-16 rounded-xl border border-line bg-slate-50"
            />
          </div>
        )}
        {data !== undefined && (
          <>
            <p
              role="status"
              className={
                isFetching && !isError ? 'text-sm text-muted' : 'sr-only'
              }
            >
              {isFetching && 'Refreshing schedule…'}
            </p>
            <DayTimeline {...timeline} bookings={data} />
          </>
        )}
      </div>
    </section>
  )
}
