// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import {
  TODAY,
  bookingsUrl,
  deferred,
  editor,
  fillTime,
  renderBookingPage,
  requests,
  responses,
  seedBookings,
  server,
  timeline,
} from '../../../test/bookingUi'
import { createBooking, deleteBooking } from '../api/bookingsApi'
import type { Booking } from '../domain/booking'

const existing: Booking = {
  id: 'existing',
  date: TODAY,
  start: '10:00',
  end: '11:00',
  title: 'Planning',
}
const newBooking = () => screen.getByRole('button', { name: 'New booking' })
const title = () => editor().getByLabelText(/Title/)
const start = () => editor().getByLabelText('Start time')
const end = () => editor().getByLabelText('End time')
const submit = () => editor().getByRole('button', { name: 'Create booking' })
const methods = () => requests.map(({ method }) => method)
const conflictText =
  'This time is no longer available. Choose another interval.'

function failNextScheduleRead() {
  server.use(
    http.get(
      bookingsUrl,
      () =>
        HttpResponse.json(
          {
            code: 'INTERNAL_ERROR',
            message: 'Schedule is temporarily unavailable.',
          },
          { status: 500 },
        ),
      { once: true },
    ),
  )
}

describe('create booking', () => {
  it('prefills a chosen interval, saves once, announces success and closes the form', async () => {
    const user = renderBookingPage()
    await user.click(
      (await timeline()).getByRole('button', { name: 'Book 09:00–18:00' }),
    )
    expect(start()).toHaveValue('09:00')
    expect(end()).toHaveValue('09:30')
    expect(editor().getByLabelText('Date')).toHaveAttribute('readonly')
    await user.type(title(), 'Design review')
    await fillTime(user, end(), '10:00')
    await user.click(submit())

    expect(await screen.findByText('Booking created.')).toBeVisible()
    expect(
      screen.queryByRole('region', { name: 'New booking' }),
    ).not.toBeInTheDocument()
    expect(
      await (await timeline()).findByRole('heading', { name: 'Design review' }),
    ).toBeVisible()
    expect(methods()).toEqual(['GET', 'POST', 'GET'])
  })

  it.each([
    ['09:00', '09:00', 'The end time must be after the start time.'],
    ['09:00', '09:29', 'The booking is shorter than the minimum duration.'],
    ['10:15', '10:45', conflictText],
  ])(
    'blocks invalid times %s–%s without sending POST',
    async (startTime, endTime, message) => {
      seedBookings(existing)
      const user = renderBookingPage()
      await timeline()
      await user.click(newBooking())
      await user.type(title(), 'Draft title')
      await fillTime(user, start(), startTime)
      await fillTime(user, end(), endTime)
      await user.click(submit())
      expect(editor().getByRole('alert')).toHaveTextContent(message)
      expect(title()).toHaveValue('Draft title')
      expect(start()).toHaveValue(startTime)
      expect(end()).toHaveValue(endTime)
      if (message !== conflictText) {
        expect(end()).toHaveAttribute('aria-invalid', 'true')
        expect(end()).toHaveAccessibleDescription(
          expect.stringContaining(message),
        )
      }
      expect(methods()).toEqual(['GET'])
    },
  )

  it('prevents a duplicate submit while a write is pending', async () => {
    const gate = deferred()
    server.use(http.post(bookingsUrl, () => gate.promise.then(() => undefined)))
    try {
      const user = renderBookingPage()
      await timeline()
      await user.click(newBooking())
      await user.dblClick(submit())
      const saving = await editor().findByRole('button', { name: 'Saving…' })
      expect(saving).toBeDisabled()
      await user.click(saving)
      expect(methods().filter((method) => method === 'POST')).toHaveLength(1)
      gate.release()
      expect(await screen.findByText('Booking created.')).toBeVisible()
      expect(
        await (await timeline()).findAllByRole('heading', { name: 'Reserved' }),
      ).toHaveLength(1)
      expect(methods().filter((method) => method === 'POST')).toHaveLength(1)
    } finally {
      gate.release()
    }
  })

  it('associates multiple server field errors and keeps a rejected draft', async () => {
    server.use(
      http.post(
        bookingsUrl,
        () =>
          HttpResponse.json(
            {
              code: 'VALIDATION_FAILED',
              message: 'Check the booking fields.',
              fieldErrors: {
                start: 'Choose a different start.',
                end: 'Choose a different end.',
              },
            },
            { status: 422 },
          ),
        { once: true },
      ),
    )
    const user = renderBookingPage()
    await timeline()
    await user.click(newBooking())
    await user.type(title(), 'Still a draft')
    await user.click(submit())

    expect(await editor().findByRole('alert')).toHaveTextContent(
      'Check the booking fields.',
    )
    expect(title()).toHaveValue('Still a draft')
    expect(start()).toHaveAttribute('aria-invalid', 'true')
    expect(end()).toHaveAttribute('aria-invalid', 'true')
    expect(start()).toHaveAccessibleDescription(
      expect.stringContaining('Choose a different start.'),
    )
    expect(end()).toHaveAccessibleDescription(
      expect.stringContaining('Choose a different end.'),
    )
  })
})

describe('conflict and refresh recovery', () => {
  it('handles a real POST conflict, updates the timeline, and lets the user book a different interval', async () => {
    const user = renderBookingPage()
    await timeline()
    await user.click(newBooking())
    await user.type(title(), 'My planning')
    await fillTime(user, start(), '10:05')
    await fillTime(user, end(), '10:35')
    await createBooking({
      date: TODAY,
      start: '10:00',
      end: '11:00',
      title: 'Other reservation',
    })
    await user.click(submit())

    expect(await editor().findByRole('alert')).toHaveTextContent(conflictText)
    expect(responses).toContainEqual({ method: 'POST', status: 409 })
    expect(title()).toHaveValue('My planning')
    expect(start()).toHaveValue('10:05')
    expect(end()).toHaveValue('10:35')
    expect(
      await (
        await timeline()
      ).findByRole('heading', { name: 'Other reservation' }),
    ).toBeVisible()
    await user.click(
      (await timeline()).getByRole('button', { name: 'Book 11:00–18:00' }),
    )
    expect(title()).toHaveValue('My planning')
    expect(start()).toHaveValue('11:00')
    expect(end()).toHaveValue('11:30')
    await user.click(submit())
    expect(await screen.findByText('Booking created.')).toBeVisible()
    expect(
      await (await timeline()).findByRole('heading', { name: 'My planning' }),
    ).toBeVisible()
    expect(methods()).toEqual(['GET', 'POST', 'POST', 'GET', 'POST', 'GET'])
  })

  it('handles a real PATCH conflict without replacing the original booking or the edit draft', async () => {
    seedBookings(existing)
    const user = renderBookingPage()
    await user.click(
      (await timeline()).getByRole('button', { name: /Edit Planning/ }),
    )
    const form = editor('Edit booking')
    await user.clear(form.getByLabelText(/Title/))
    await user.type(form.getByLabelText(/Title/), 'Updated draft')
    await fillTime(user, form.getByLabelText('End time'), '11:30')
    await createBooking({
      date: TODAY,
      start: '11:00',
      end: '12:00',
      title: 'Other reservation',
    })
    await user.click(form.getByRole('button', { name: 'Save changes' }))

    expect(await form.findByRole('alert')).toHaveTextContent(conflictText)
    expect(responses).toContainEqual({ method: 'PATCH', status: 409 })
    expect(form.getByLabelText(/Title/)).toHaveValue('Updated draft')
    expect(form.getByLabelText('Start time')).toHaveValue('10:00')
    expect(form.getByLabelText('End time')).toHaveValue('11:30')
    expect(
      await (
        await timeline()
      ).findByRole('heading', { name: 'Other reservation' }),
    ).toBeVisible()
    expect(
      (await timeline()).getByRole('heading', { name: 'Planning' }),
    ).toBeVisible()
    expect(methods()).toEqual(['GET', 'POST', 'PATCH', 'GET'])
  })

  it('preserves the conflict and draft after a failed refresh, then retries only GET', async () => {
    const user = renderBookingPage()
    await timeline()
    await user.click(newBooking())
    await user.type(title(), 'Keep my draft')
    await createBooking({
      date: TODAY,
      start: '09:00',
      end: '10:00',
      title: 'Other reservation',
    })
    failNextScheduleRead()
    await user.click(submit())

    expect(await editor().findByRole('alert')).toHaveTextContent(conflictText)
    expect(
      await screen.findByText('Could not refresh the schedule'),
    ).toBeVisible()
    expect(title()).toHaveValue('Keep my draft')
    expect(start()).toHaveValue('09:00')
    expect(end()).toHaveValue('09:30')
    const beforeRetry = requests.length
    await user.click(screen.getByRole('button', { name: 'Retry schedule' }))
    expect(
      await (
        await timeline()
      ).findByRole('heading', { name: 'Other reservation' }),
    ).toBeVisible()
    expect(methods().slice(beforeRetry)).toEqual(['GET'])
    expect(editor().getByRole('alert')).toHaveTextContent(conflictText)
    expect(title()).toHaveValue('Keep my draft')
    expect(start()).toHaveValue('09:00')
    expect(end()).toHaveValue('09:30')
  })

  it('reports a successful write even if the following GET fails and never sends the write twice', async () => {
    const user = renderBookingPage()
    await timeline()
    await user.click(newBooking())
    await user.type(title(), 'Saved once')
    failNextScheduleRead()
    await user.click(submit())

    expect(await screen.findByText('Booking created.')).toBeVisible()
    expect(
      await screen.findByText('Could not refresh the schedule'),
    ).toBeVisible()
    expect(
      screen.queryByRole('region', { name: 'New booking' }),
    ).not.toBeInTheDocument()
    expect(responses).toContainEqual({ method: 'POST', status: 201 })
    await user.click(screen.getByRole('button', { name: 'Retry schedule' }))
    expect(
      await (await timeline()).findAllByRole('heading', { name: 'Saved once' }),
    ).toHaveLength(1)
    expect(screen.getByText('Booking created.')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(methods()).toEqual(['GET', 'POST', 'GET', 'GET'])
  })
})

describe('edit and delete', () => {
  it('prefills existing values, updates time and title, and can clear the title', async () => {
    seedBookings(existing)
    const user = renderBookingPage()
    await user.click(
      (await timeline()).getByRole('button', { name: /Edit Planning/ }),
    )
    let form = editor('Edit booking')
    expect(form.getByLabelText(/Title/)).toHaveValue('Planning')
    expect(form.getByLabelText('Start time')).toHaveValue('10:00')
    expect(form.getByLabelText('End time')).toHaveValue('11:00')
    await user.clear(form.getByLabelText(/Title/))
    await user.type(form.getByLabelText(/Title/), 'Renamed')
    await fillTime(user, form.getByLabelText('End time'), '11:30')
    await user.click(form.getByRole('button', { name: 'Save changes' }))
    expect(
      await (await timeline()).findByRole('heading', { name: 'Renamed' }),
    ).toBeVisible()
    expect((await timeline()).getByText('10:00–11:30')).toBeVisible()

    await user.click(
      (await timeline()).getByRole('button', { name: /Edit Renamed/ }),
    )
    form = editor('Edit booking')
    await user.clear(form.getByLabelText(/Title/))
    await user.click(form.getByRole('button', { name: 'Save changes' }))
    expect(
      await (await timeline()).findByRole('heading', { name: 'Reserved' }),
    ).toBeVisible()
    expect(
      responses.filter(
        ({ method, status }) => method === 'PATCH' && status === 200,
      ),
    ).toHaveLength(2)
  })

  it('lets the user cancel deletion, then removes only after confirmation and makes the window bookable', async () => {
    seedBookings(existing)
    const user = renderBookingPage()
    const day = await timeline()
    const remove = day.getByRole('button', { name: /Delete Planning/ })
    await user.click(remove)
    let dialog = within(screen.getByRole('dialog', { name: 'Delete booking?' }))
    expect(dialog.getByText('Planning')).toBeVisible()
    expect(dialog.getByText('10:00–11:00')).toBeVisible()
    await user.click(dialog.getByRole('button', { name: 'Cancel' }))
    expect(day.getByRole('heading', { name: 'Planning' })).toBeVisible()
    expect(methods()).toEqual(['GET'])

    await user.click(remove)
    dialog = within(screen.getByRole('dialog', { name: 'Delete booking?' }))
    await user.click(dialog.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Booking deleted.')).toBeVisible()
    expect(
      await (
        await timeline()
      ).findByRole('button', { name: 'Book 09:00–18:00' }),
    ).toBeEnabled()
    expect(
      day.queryByRole('heading', { name: 'Planning' }),
    ).not.toBeInTheDocument()
    expect(methods()).toEqual(['GET', 'DELETE', 'GET'])
  })

  it('keeps the edit draft and refreshes the schedule when the booking was deleted elsewhere', async () => {
    seedBookings(existing)
    const user = renderBookingPage()
    await user.click(
      (await timeline()).getByRole('button', { name: /Edit Planning/ }),
    )
    const form = editor('Edit booking')
    await user.clear(form.getByLabelText(/Title/))
    await user.type(form.getByLabelText(/Title/), 'Edited elsewhere draft')
    await deleteBooking(existing.id)
    await user.click(form.getByRole('button', { name: 'Save changes' }))

    expect(await form.findByRole('alert')).toHaveTextContent(
      'This booking no longer exists.',
    )
    expect(
      await (
        await timeline()
      ).findByRole('button', { name: 'Book 09:00–18:00' }),
    ).toBeVisible()
    expect(form.getByLabelText(/Title/)).toHaveValue('Edited elsewhere draft')
    expect(form.getByRole('button', { name: 'Save changes' })).toBeDisabled()
    await waitFor(() =>
      expect(responses).toContainEqual({ method: 'PATCH', status: 404 }),
    )
    expect(methods()).toEqual(['GET', 'DELETE', 'PATCH', 'GET'])
  })
})
