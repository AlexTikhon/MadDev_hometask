import { useRef, useState } from 'react'
import { getAvailableIntervals } from '../domain/availability'
import { MIN_BOOKING_MINUTES } from '../domain/booking'
import type {
  Booking,
  BookingPatch,
  LocalDate,
  MinuteInterval,
} from '../domain/booking'
import { ROOM_TIME_ZONE, getRoomClock, toLocalTime } from '../domain/time'
import { canEditBooking, validateBooking } from '../domain/validation'
import { useBookings } from '../queries/useBookings'
import {
  useCreateBooking,
  useDeleteBooking,
  useUpdateBooking,
} from '../queries/useBookingMutations'
import { BookingForm } from './BookingForm'
import type { BookingDraft } from './BookingForm'
import { ConfirmationDialog } from './ConfirmationDialog'
import { DateNavigation } from './DateNavigation'
import { DeleteBookingDialog } from './DeleteBookingDialog'
import { SchedulePanel } from './SchedulePanel'
import { bookingFeedback, requestFeedback } from './feedback'
import type { BookingFeedback } from './feedback'
import { useRoomClock } from './useRoomClock'

interface Editor {
  date: LocalDate
  initial: BookingDraft
  draft: BookingDraft
  original?: Booking
}

type EditorAction =
  | { type: 'date'; date: LocalDate | null }
  | { type: 'editor'; editor: Editor | null }

export function BookingPage() {
  const clock = useRoomClock()
  const [selectedDate, setSelectedDate] = useState<LocalDate | null>(null)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [deleting, setDeleting] = useState<Booking | null>(null)
  const [discard, setDiscard] = useState<EditorAction | null>(null)
  const [formIssue, setFormIssue] = useState<BookingFeedback | null>(null)
  const [deleteIssue, setDeleteIssue] = useState<BookingFeedback | null>(null)
  const [notice, setNotice] = useState('')
  const scheduleHeading = useRef<HTMLHeadingElement>(null)
  const requestInFlight = useRef(false)

  const date = selectedDate ?? editor?.date ?? deleting?.date ?? clock.date
  const schedule = useBookings(date)
  const bookings = schedule.data ?? []
  const available = getAvailableIntervals(date, bookings, clock)
  const create = useCreateBooking()
  const update = useUpdateBooking()
  const remove = useDeleteBooking()
  const busy = create.isPending || update.isPending || remove.isPending
  const changed =
    editor &&
    (editor.draft.title !== editor.initial.title ||
      editor.draft.start !== editor.initial.start ||
      editor.draft.end !== editor.initial.end)

  function focusSchedule() {
    requestAnimationFrame(() => scheduleHeading.current?.focus())
  }

  function applyAction(action: EditorAction) {
    setDiscard(null)
    setFormIssue(null)
    if (action.type === 'date') {
      setSelectedDate(action.date)
      setEditor(null)
      setNotice('')
    } else {
      setEditor(action.editor)
      if (!action.editor) focusSchedule()
    }
  }

  function requestAction(action: EditorAction) {
    if (requestInFlight.current) return
    if (changed) {
      setDiscard(action)
    } else {
      applyAction(action)
    }
  }

  function changeDate(next: LocalDate | null) {
    if ((next ?? clock.date) === date) {
      setSelectedDate(next)
    } else {
      requestAction({ type: 'date', date: next })
    }
  }

  function beginCreate(preferred?: MinuteInterval) {
    if (requestInFlight.current || schedule.data === undefined) return
    const windows = getAvailableIntervals(
      date,
      bookings,
      getRoomClock(new Date()),
    )
    const slot = preferred
      ? windows.find(
          (window) =>
            window.start < preferred.end && window.end === preferred.end,
        )
      : windows[0]
    if (!slot) {
      setNotice(
        'That time is no longer available. Choose another interval or date.',
      )
      return
    }

    const start = toLocalTime(slot.start)
    const end = toLocalTime(slot.start + MIN_BOOKING_MINUTES)
    if (editor && !editor.original) {
      setEditor({ ...editor, draft: { ...editor.draft, start, end } })
      setFormIssue(null)
      document
        .getElementById('booking-editor')
        ?.scrollIntoView({ block: 'nearest' })
      return
    }

    const initial = { title: '', start, end }
    requestAction({ type: 'editor', editor: { date, initial, draft: initial } })
  }

  function beginEdit(booking: Booking) {
    if (
      !canEditBooking(booking, getRoomClock(new Date())) ||
      editor?.original?.id === booking.id
    )
      return
    const initial = {
      title: booking.title ?? '',
      start: booking.start,
      end: booking.end,
    }
    requestAction({
      type: 'editor',
      editor: {
        date: booking.date,
        initial,
        draft: initial,
        original: booking,
      },
    })
  }

  function changeField(field: keyof BookingDraft, value: string) {
    setEditor(
      (current) =>
        current && { ...current, draft: { ...current.draft, [field]: value } },
    )
    setFormIssue((current) => {
      if (!current?.fieldErrors?.[field]) return current
      const fieldErrors = { ...current.fieldErrors }
      delete fieldErrors[field]
      return Object.keys(fieldErrors).length
        ? { ...current, fieldErrors }
        : null
    })
  }

  async function submitBooking() {
    if (!editor || requestInFlight.current || formIssue?.missing) return

    const { date, draft, original } = editor
    const currentOriginal =
      original && (bookings.find(({ id }) => id === original.id) ?? original)
    const result = validateBooking(
      { date, ...draft },
      bookings,
      getRoomClock(new Date()),
      currentOriginal,
    )
    if (!result.ok) {
      setFormIssue(bookingFeedback(result.issue))
      return
    }

    requestInFlight.current = true
    setFormIssue(null)
    setNotice('')
    try {
      if (currentOriginal) {
        const { start, end, title } = result.booking
        const patch: BookingPatch = { start, end }
        if (title !== undefined || currentOriginal.title !== undefined)
          patch.title = title ?? null
        await update.mutateAsync({ date, id: currentOriginal.id, patch })
      } else {
        await create.mutateAsync(result.booking)
      }

      setEditor(null)
      setNotice(currentOriginal ? 'Booking updated.' : 'Booking created.')
      focusSchedule()
    } catch (error) {
      setFormIssue(requestFeedback(error))
    } finally {
      requestInFlight.current = false
    }
  }

  function beginDelete(booking: Booking) {
    if (requestInFlight.current) return
    setDeleteIssue(null)
    setDeleting(booking)
  }

  async function confirmDelete() {
    if (!deleting || requestInFlight.current || deleteIssue?.missing) return
    requestInFlight.current = true
    setDeleteIssue(null)
    setNotice('')
    try {
      await remove.mutateAsync({ date: deleting.date, id: deleting.id })
      if (editor?.original?.id === deleting.id) {
        setFormIssue({
          message: 'This booking was deleted. Your draft is still shown here.',
          missing: true,
        })
      }
      setDeleting(null)
      setNotice('Booking deleted.')
      focusSchedule()
    } catch (error) {
      setDeleteIssue(requestFeedback(error))
    } finally {
      requestInFlight.current = false
    }
  }

  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex min-h-17 max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-7">
          <div className="flex items-center gap-2.5">
            <span className="room-mark" aria-hidden="true" />
            <p className="font-bold tracking-tight">Meeting Room</p>
          </div>
          <p className="rounded-lg border border-line bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-muted">
            <span className="sr-only">Room time zone </span>
            {ROOM_TIME_ZONE}
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-7 pb-10 sm:px-7 sm:pt-9">
        <DateNavigation
          date={date}
          today={clock.date}
          disabled={busy}
          onChange={changeDate}
        />

        <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
          <SchedulePanel
            date={date}
            clock={clock}
            schedule={schedule}
            heading={scheduleHeading}
            notice={notice}
            available={available}
            disabled={busy}
            onCreate={beginCreate}
            onEdit={beginEdit}
            onDelete={beginDelete}
          />

          <div
            id="booking-editor"
            className="min-w-0 scroll-mt-4 lg:sticky lg:top-5"
          >
            {editor ? (
              <BookingForm
                key={`${editor.date}/${editor.original?.id ?? editor.initial.start}`}
                date={editor.date}
                editing={Boolean(editor.original)}
                draft={editor.draft}
                issue={formIssue}
                busy={busy}
                onChange={changeField}
                onSubmit={() => void submitBooking()}
                onCancel={() => requestAction({ type: 'editor', editor: null })}
              />
            ) : (
              <section
                className="panel p-5 sm:p-6"
                aria-labelledby="book-room-heading"
              >
                <h2
                  id="book-room-heading"
                  className="text-xl font-bold tracking-tight"
                >
                  Book the room
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted">
                  {schedule.data === undefined
                    ? 'Availability is shown once the schedule loads.'
                    : date < clock.date
                      ? 'Past dates are available for review.'
                      : available.length === 0
                        ? 'No available intervals fit a booking on this date.'
                        : 'Start a new booking or pick an available interval on the timeline.'}
                </p>
                <button
                  type="button"
                  className="button-primary mt-4 w-full"
                  disabled={
                    schedule.data === undefined ||
                    available.length === 0 ||
                    busy
                  }
                  onClick={() => beginCreate()}
                >
                  <span aria-hidden="true" className="text-lg leading-none">
                    +
                  </span>{' '}
                  New booking
                </button>
              </section>
            )}
          </div>
        </div>
      </main>

      {discard && (
        <ConfirmationDialog
          title="Discard unsaved changes?"
          confirmLabel="Discard changes"
          fallbackFocus={scheduleHeading}
          onConfirm={() => applyAction(discard)}
          onCancel={() => setDiscard(null)}
        >
          <p>Your changes will be lost if you continue.</p>
        </ConfirmationDialog>
      )}
      {deleting && (
        <DeleteBookingDialog
          booking={deleting}
          issue={deleteIssue}
          pending={remove.isPending}
          fallbackFocus={scheduleHeading}
          onConfirm={() => void confirmDelete()}
          onCancel={() => {
            if (!requestInFlight.current) setDeleting(null)
          }}
        />
      )}
    </>
  )
}
