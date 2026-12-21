import { useEffect, useId } from 'react'
import type { RefObject } from 'react'
import { MAX_BOOKING_MINUTES, MIN_BOOKING_MINUTES } from '../domain/booking'
import type { LocalDate } from '../domain/booking'
import type { BookingFeedback } from './feedback'
import { formatDate } from './format'

export interface BookingDraft {
  title: string
  start: string
  end: string
}

interface BookingFormProps {
  date: LocalDate
  editing: boolean
  draft: BookingDraft
  issue: BookingFeedback | null
  busy: boolean
  heading: RefObject<HTMLHeadingElement | null>
  onChange: (field: keyof BookingDraft, value: string) => void
  onSubmit: () => void
  onCancel: () => void
}

export function BookingForm({
  date,
  editing,
  draft,
  issue,
  busy,
  heading,
  onChange,
  onSubmit,
  onCancel,
}: BookingFormProps) {
  const id = useId()

  useEffect(() => {
    heading.current?.focus()
  }, [heading])

  const errors = issue?.fieldErrors
  const durationHint = `${id}-duration`

  return (
    <section className="panel" aria-labelledby={`${id}-heading`}>
      <header className="border-b border-line px-5 py-5 sm:px-6">
        <h2
          id={`${id}-heading`}
          ref={heading}
          tabIndex={-1}
          className="text-xl font-bold tracking-tight"
        >
          {editing ? 'Edit booking' : 'New booking'}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {editing
            ? 'Update the reservation details.'
            : 'Reserve time in the meeting room.'}
        </p>
      </header>
      <form
        className="space-y-4 p-5 sm:p-6"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        {issue && (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm leading-5 text-rose-800"
          >
            {issue.message}
          </p>
        )}
        <div>
          <label
            htmlFor={`${id}-title`}
            className="mb-1.5 flex flex-wrap items-baseline justify-between gap-1 text-sm font-semibold"
          >
            Title{' '}
            <span className="text-xs font-normal text-muted">Optional</span>
          </label>
          <input
            id={`${id}-title`}
            className="field"
            placeholder="e.g. Design review"
            value={draft.title}
            autoComplete="off"
            disabled={busy}
            aria-invalid={Boolean(errors?.title)}
            aria-describedby={errors?.title ? `${id}-title-error` : undefined}
            onChange={(event) => onChange('title', event.currentTarget.value)}
          />
          {errors?.title && (
            <p id={`${id}-title-error`} className="mt-1 text-sm text-rose-800">
              {errors.title}
            </p>
          )}
        </div>
        <div>
          <label
            htmlFor={`${id}-date`}
            className="mb-1.5 block text-sm font-semibold"
          >
            Date
          </label>
          <input
            id={`${id}-date`}
            className="field bg-slate-50!"
            value={formatDate(date)}
            readOnly
            aria-invalid={Boolean(errors?.date)}
            aria-describedby={errors?.date ? `${id}-date-error` : undefined}
          />
          {errors?.date && (
            <p id={`${id}-date-error`} className="mt-1 text-sm text-rose-800">
              {errors.date}
            </p>
          )}
        </div>
        <div className="grid gap-3 min-[360px]:grid-cols-2">
          {(['start', 'end'] as const).map((field) => (
            <div className="min-w-0" key={field}>
              <label
                htmlFor={`${id}-${field}`}
                className="mb-1.5 block text-sm font-semibold"
              >
                {field === 'start' ? 'Start time' : 'End time'}
              </label>
              <input
                id={`${id}-${field}`}
                type="time"
                step={60}
                required
                className="field tabular-nums"
                value={draft[field]}
                disabled={busy}
                aria-invalid={Boolean(errors?.[field])}
                aria-describedby={
                  errors?.[field]
                    ? `${id}-${field}-error ${durationHint}`
                    : durationHint
                }
                onChange={(event) => onChange(field, event.currentTarget.value)}
              />
              {errors?.[field] && (
                <p
                  id={`${id}-${field}-error`}
                  className="mt-1 text-sm text-rose-800"
                >
                  {errors[field]}
                </p>
              )}
            </div>
          ))}
        </div>
        <p id={durationHint} className="text-xs leading-5 text-muted">
          Reservations last {MIN_BOOKING_MINUTES}–{MAX_BOOKING_MINUTES} minutes.
        </p>

        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <button
            type="button"
            className="button-neutral"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="button-primary"
            disabled={busy || issue?.missing}
          >
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Create booking'}
          </button>
        </div>
      </form>
    </section>
  )
}
