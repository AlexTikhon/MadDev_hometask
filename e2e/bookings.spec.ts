import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const today = '2027-01-04'
const future = '2027-01-05'
const instant = new Date('2027-01-03T23:30:00.500Z')
const timeline = (page: Page) =>
  page.getByRole('list', { name: 'Daily timeline' })
const datePicker = (page: Page) => page.getByLabel('Choose date')
const newForm = (page: Page) =>
  page.getByRole('region', { name: 'New booking' })

async function openSchedule(page: Page) {
  await page.clock.setFixedTime(instant)
  await page.goto('/')
  await expect(timeline(page)).toBeVisible()
  await expect(datePicker(page)).toHaveValue(today)
  await expect(page.getByText('Europe/Warsaw', { exact: false })).toBeVisible()
}

async function openNewBooking(page: Page) {
  await page.getByRole('button', { name: 'New booking', exact: true }).click()
  return newForm(page)
}

async function reserveThroughApi(page: Page, date: string, title: string) {
  const result = await page.evaluate(
    async ({ date, title }) => {
      const response = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, title, start: '09:00', end: '10:00' }),
      })
      return {
        status: response.status,
        booking: (await response.json()) as { title: string },
      }
    },
    { date, title },
  )
  expect(result.status).toBe(201)
  expect(result.booking.title).toBe(title)
}

async function fieldContrast(field: ReturnType<Page['getByLabel']>) {
  return field.evaluate((input) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas 2D context is unavailable.')

    const style = getComputedStyle(input)
    const background = style.backgroundColor
    const luminance = (color: string) => {
      context.clearRect(0, 0, 1, 1)
      context.fillStyle = background
      context.fillRect(0, 0, 1, 1)
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
      const weights = [0.2126, 0.7152, 0.0722]
      return [...context.getImageData(0, 0, 1, 1).data]
        .slice(0, 3)
        .reduce((sum, channel, index) => {
          const value = channel / 255
          const linear =
            value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
          return sum + weights[index] * linear
        }, 0)
    }

    const againstBackground = (color: string) => {
      const [dark, light] = [luminance(background), luminance(color)].sort(
        (a, b) => a - b,
      )
      return (light + 0.05) / (dark + 0.05)
    }
    return {
      placeholder: againstBackground(
        getComputedStyle(input, '::placeholder').color,
      ),
      border: againstBackground(style.borderTopColor),
    }
  })
}

test('creates a future booking, persists it across reload, edits it and frees the time on deletion', async ({
  page,
}) => {
  await openSchedule(page)
  await datePicker(page).fill(future)
  await expect(
    timeline(page).getByRole('button', { name: 'Book 09:00–18:00' }),
  ).toBeEnabled()
  const create = await openNewBooking(page)
  await create.getByLabel(/Title/).fill('Sprint planning')
  await create.getByLabel('End time').fill('10:00')
  await create.getByRole('button', { name: 'Create booking' }).click()
  await expect(page.getByText('Booking created.')).toBeVisible()
  await expect(
    timeline(page).getByRole('heading', { name: 'Sprint planning' }),
  ).toBeVisible()

  await page.reload()
  await expect(datePicker(page)).toHaveValue(today)
  await datePicker(page).fill(future)
  await expect(
    timeline(page).getByRole('heading', { name: 'Sprint planning' }),
  ).toBeVisible()
  await timeline(page)
    .getByRole('button', { name: /Edit Sprint planning/ })
    .click()
  const edit = page.getByRole('region', { name: 'Edit booking' })
  await expect(edit.getByLabel('End time')).toHaveValue('10:00')
  await edit.getByLabel(/Title/).fill('Planning review')
  await edit.getByLabel('End time').fill('10:30')
  await edit.getByRole('button', { name: 'Save changes' }).click()
  await expect(
    timeline(page).getByRole('heading', { name: 'Planning review' }),
  ).toBeVisible()
  await expect(
    timeline(page).getByText('09:00–10:30', { exact: true }),
  ).toBeVisible()

  await timeline(page)
    .getByRole('button', { name: /Delete Planning review/ })
    .click()
  const dialog = page.getByRole('dialog', { name: 'Delete booking?' })
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText('Booking deleted.')).toBeVisible()
  await expect(
    timeline(page).getByRole('heading', { name: 'Planning review' }),
  ).toHaveCount(0)
  await expect(
    timeline(page).getByRole('button', { name: 'Book 09:00–18:00' }),
  ).toBeEnabled()
})

test('recovers from a real MSW conflict without losing title or time', async ({
  page,
}) => {
  await openSchedule(page)
  const form = await openNewBooking(page)
  await form.getByLabel(/Title/).fill('My reservation')
  await form.getByLabel('Start time').fill('09:15')
  await form.getByLabel('End time').fill('09:45')
  await reserveThroughApi(page, today, 'Other reservation')

  const conflict = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/bookings' &&
      response.request().method() === 'POST' &&
      response.status() === 409,
  )
  await form.getByRole('button', { name: 'Create booking' }).click()
  expect(await (await conflict).json()).toMatchObject({
    code: 'BOOKING_CONFLICT',
  })
  await expect(form.getByRole('alert')).toHaveText(
    'This time is no longer available. Choose another interval.',
  )
  await expect(form.getByLabel(/Title/)).toHaveValue('My reservation')
  await expect(form.getByLabel('Start time')).toHaveValue('09:15')
  await expect(form.getByLabel('End time')).toHaveValue('09:45')
  await expect(
    timeline(page).getByRole('heading', { name: 'Other reservation' }),
  ).toBeVisible()

  await timeline(page).getByRole('button', { name: 'Book 10:00–18:00' }).click()
  await expect(form.getByRole('heading', { name: 'New booking' })).toBeFocused()
  await expect(form.getByLabel(/Title/)).toHaveValue('My reservation')
  await expect(form.getByLabel('Start time')).toHaveValue('10:00')
  await expect(form.getByLabel('End time')).toHaveValue('10:30')
  await form.getByRole('button', { name: 'Create booking' }).click()
  await expect(
    timeline(page).getByRole('heading', { name: 'My reservation' }),
  ).toBeVisible()
  await expect(form).toHaveCount(0)
})

test('uses the room date after midnight and exposes usable form fields on a 390px viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.install({ time: new Date('2027-01-03T22:58:00Z') })
  await page.goto('/')
  await expect(timeline(page)).toBeVisible()
  await expect(datePicker(page)).toHaveValue('2027-01-03')

  const untilMidnight = await page.evaluate(
    () => Date.parse('2027-01-03T23:00:00.002Z') - Date.now(),
  )
  await page.clock.fastForward(untilMidnight)
  await expect(datePicker(page)).toHaveValue(today)

  await datePicker(page).fill(future)
  const form = await openNewBooking(page)
  const contrast = await fieldContrast(form.getByLabel(/Title/))
  expect(contrast.placeholder).toBeGreaterThanOrEqual(4.5)
  expect(contrast.border).toBeGreaterThanOrEqual(3)
  await form.getByLabel('Start time').fill('09:17')
  await form.getByLabel('End time').fill('09:46')
  await form.getByRole('button', { name: 'Create booking' }).click()
  await expect(form.getByLabel('End time')).toHaveAttribute(
    'aria-invalid',
    'true',
  )
  await expect(form.getByLabel('End time')).toHaveAccessibleDescription(
    /shorter than the minimum duration/,
  )
  await form.getByLabel('End time').fill('09:47')
  await expect(form.getByLabel('End time')).toHaveAttribute(
    'aria-invalid',
    'false',
  )
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)

  await page.setViewportSize({ width: 320, height: 900 })
  expect((await datePicker(page).boundingBox())?.width).toBeGreaterThanOrEqual(
    120,
  )
  expect(
    (await form.getByLabel('Start time').boundingBox())?.width,
  ).toBeGreaterThanOrEqual(130)
  expect(
    (await form.getByLabel('End time').boundingBox())?.width,
  ).toBeGreaterThanOrEqual(130)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320)
})

test('opens the delete dialog using the keyboard, traps focus and restores it on Escape', async ({
  page,
}) => {
  await openSchedule(page)
  await reserveThroughApi(page, today, 'Keyboard review')
  await page.reload()
  const trigger = timeline(page).getByRole('button', {
    name: /Delete Keyboard review/,
  })
  await expect(trigger).toBeVisible()
  for (let step = 0; step < 20; step++) {
    await page.keyboard.press('Tab')
    if (await trigger.evaluate((button) => button === document.activeElement))
      break
  }
  await expect(trigger).toBeFocused()
  await page.keyboard.press('Enter')

  const dialog = page.getByRole('dialog', { name: 'Delete booking?' })
  const cancel = dialog.getByRole('button', { name: 'Cancel' })
  const remove = dialog.getByRole('button', { name: 'Delete', exact: true })
  await expect(dialog).toBeVisible()
  await expect(cancel).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(remove).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(cancel).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expect(
    timeline(page).getByRole('heading', { name: 'Keyboard review' }),
  ).toBeVisible()
})
