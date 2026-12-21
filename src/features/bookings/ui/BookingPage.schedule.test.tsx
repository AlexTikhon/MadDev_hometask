// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import {
  TODAY,
  TOMORROW,
  bookingsUrl,
  deferred,
  editor,
  renderBookingPage,
  requests,
  seedBookings,
  server,
  timeline,
} from '../../../test/bookingUi'
import { updateBooking } from '../api/bookingsApi'
import type { Booking } from '../domain/booking'

const existing: Booking = {
  id: 'existing',
  date: TODAY,
  start: '10:00',
  end: '11:00',
  title: 'Planning',
}
const dateValue = () => screen.getByLabelText('Choose date')
const next = () => screen.getByRole('button', { name: 'Next day' })
const newBooking = () => screen.getByRole('button', { name: 'New booking' })

describe('schedule', () => {
  it('shows loading until the selected schedule arrives', async () => {
    seedBookings(existing)
    const gate = deferred()
    server.use(http.get(bookingsUrl, () => gate.promise.then(() => undefined)))
    try {
      renderBookingPage()
      expect(screen.getByText('Loading schedule…')).toBeVisible()
      expect(
        screen.queryByRole('list', { name: 'Daily timeline' }),
      ).not.toBeInTheDocument()
      expect(newBooking()).toBeDisabled()
      gate.release()
      expect(
        await (await timeline()).findByRole('heading', { name: 'Planning' }),
      ).toBeVisible()
    } finally {
      gate.release()
    }
  })

  it('shows an empty workday before opening and after selecting a future date', async () => {
    const user = renderBookingPage()
    expect(
      await (
        await timeline()
      ).findByRole('button', { name: 'Book 09:00–18:00' }),
    ).toBeEnabled()
    expect(dateValue()).toHaveValue(TODAY)
    await user.click(next())
    expect(dateValue()).toHaveValue(TOMORROW)
    expect(
      await (
        await timeline()
      ).findByRole('button', { name: 'Book 09:00–18:00' }),
    ).toBeEnabled()
    expect(newBooking()).toBeEnabled()
    expect(
      requests.map((request) => new URL(request.url).searchParams.get('date')),
    ).toEqual([TODAY, TOMORROW])
  })

  it('recovers from an initial GET error through the Retry action', async () => {
    seedBookings(existing)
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
    const user = renderBookingPage()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the schedule',
    )
    await user.click(screen.getByRole('button', { name: 'Retry schedule' }))
    expect(
      await (await timeline()).findByRole('heading', { name: 'Planning' }),
    ).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(requests.map(({ method }) => method)).toEqual(['GET', 'GET'])
  })

  it('cancels the older date request and keeps the selected day after a late response', async () => {
    const later = { ...existing, id: 'later', date: TOMORROW, title: 'Demo' }
    seedBookings(existing, later)
    const gate = deferred()
    const completed = deferred()
    let older: Request | undefined
    server.use(
      http.get(bookingsUrl, async ({ request }) => {
        if (new URL(request.url).searchParams.get('date') !== TODAY) return
        older = request
        await gate.promise
        completed.release()
        return HttpResponse.json([existing])
      }),
    )
    try {
      const user = renderBookingPage()
      await waitFor(() => expect(older).toBeDefined())
      await user.click(next())
      expect(
        await (await timeline()).findByRole('heading', { name: 'Demo' }),
      ).toBeVisible()
      expect(older?.signal.aborted).toBe(true)
      await act(async () => {
        gate.release()
        await completed.promise
      })
      expect(dateValue()).toHaveValue(TOMORROW)
      expect(
        (await timeline()).queryByRole('heading', { name: 'Planning' }),
      ).not.toBeInTheDocument()
      expect(
        (await timeline()).getByRole('heading', { name: 'Demo' }),
      ).toBeVisible()
    } finally {
      gate.release()
    }
  })
})

describe('draft and time boundaries', () => {
  it('keeps edited fields when a background refetch returns a changed record', async () => {
    seedBookings(existing)
    const user = renderBookingPage()
    await user.click(
      await (await timeline()).findByRole('button', { name: /Edit Planning/ }),
    )
    const form = editor('Edit booking')
    await user.clear(form.getByLabelText(/Title/))
    await user.type(form.getByLabelText(/Title/), 'My unsaved title')
    await updateBooking(existing.id, {
      title: 'Updated elsewhere',
      end: '11:30',
    })
    vi.setSystemTime(new Date('2027-01-03T07:01:00.500Z'))
    fireEvent(document, new Event('visibilitychange', { bubbles: true }))

    expect(
      await (
        await timeline()
      ).findByRole('heading', { name: 'Updated elsewhere' }),
    ).toBeVisible()
    expect(form.getByLabelText(/Title/)).toHaveValue('My unsaved title')
    expect(form.getByLabelText('Start time')).toHaveValue('10:00')
    expect(form.getByLabelText('End time')).toHaveValue('11:00')
  })

  it('keeps an unsaved draft when cancelling close or navigation and discards it only on confirmation', async () => {
    const user = renderBookingPage()
    await timeline()
    await user.click(newBooking())
    await user.type(editor().getByLabelText(/Title/), 'Keep this draft')

    await user.click(editor().getByRole('button', { name: 'Cancel' }))
    let confirm = within(
      screen.getByRole('dialog', { name: 'Discard unsaved changes?' }),
    )
    await user.click(confirm.getByRole('button', { name: 'Cancel' }))
    expect(editor().getByLabelText(/Title/)).toHaveValue('Keep this draft')

    await user.click(next())
    confirm = within(
      screen.getByRole('dialog', { name: 'Discard unsaved changes?' }),
    )
    await user.click(confirm.getByRole('button', { name: 'Cancel' }))
    expect(dateValue()).toHaveValue(TODAY)
    expect(editor().getByLabelText(/Title/)).toHaveValue('Keep this draft')

    await user.click(next())
    await user.click(screen.getByRole('button', { name: 'Discard changes' }))
    expect(dateValue()).toHaveValue(TOMORROW)
    expect(
      screen.queryByRole('region', { name: 'New booking' }),
    ).not.toBeInTheDocument()
    await timeline()
    await user.click(newBooking())
    expect(editor().getByLabelText(/Title/)).toHaveValue('')
  })

  it('moves focus into the existing form when selecting another slot and keeps its title', async () => {
    seedBookings(existing)
    const user = renderBookingPage()
    const day = await timeline()
    await user.click(day.getByRole('button', { name: 'Book 09:00–10:00' }))
    await user.type(editor().getByLabelText(/Title/), 'Draft')
    const later = day.getByRole('button', { name: 'Book 11:00–18:00' })
    later.focus()
    await user.keyboard('{Enter}')

    expect(editor().getByRole('heading', { name: 'New booking' })).toHaveFocus()
    expect(editor().getByLabelText(/Title/)).toHaveValue('Draft')
    expect(editor().getByLabelText('Start time')).toHaveValue('11:00')
    await user.tab()
    expect(editor().getByLabelText(/Title/)).toHaveFocus()
  })

  it('shows past bookings for review and disables creation and edits', async () => {
    seedBookings({ ...existing, date: '2027-01-02' })
    const user = renderBookingPage()
    await timeline()
    await user.click(screen.getByRole('button', { name: 'Previous day' }))
    const day = await timeline()
    expect(day.getByRole('button', { name: /Edit Planning/ })).toBeDisabled()
    expect(day.getByRole('button', { name: /Delete Planning/ })).toBeEnabled()
    expect(
      day.queryByRole('button', { name: /^Book / }),
    ).not.toBeInTheDocument()
    expect(newBooking()).toBeDisabled()
  })

  it('marks an ongoing booking and a short gap distinctly, then refreshes availability on return after closing', async () => {
    vi.setSystemTime(new Date('2027-01-03T09:15:00.500Z'))
    seedBookings(existing, {
      ...existing,
      id: 'second',
      title: 'Review',
      start: '11:15',
      end: '12:00',
    })
    renderBookingPage()
    const day = await timeline()
    expect(day.getByText('In progress')).toBeVisible()
    expect(day.getByRole('button', { name: /Edit Planning/ })).toBeDisabled()
    expect(day.getByRole('button', { name: /Edit Review/ })).toBeEnabled()
    expect(day.getByText('Free · too short')).toBeVisible()
    expect(
      day.queryByRole('button', { name: 'Book 11:00–11:15' }),
    ).not.toBeInTheDocument()

    vi.setSystemTime(new Date('2027-01-03T17:01:00.500Z'))
    fireEvent.focus(window)
    expect(day.queryByText('In progress')).not.toBeInTheDocument()
    expect(day.getByRole('button', { name: /Edit Review/ })).toBeDisabled()
    expect(newBooking()).toBeDisabled()
  })
})
