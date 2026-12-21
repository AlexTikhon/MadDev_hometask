import { useEffect, useState } from 'react'
import { getRoomClock, MILLISECONDS_PER_MINUTE } from '../domain/time'

export function useRoomClock() {
  const [clock, setClock] = useState(() => getRoomClock(new Date()))

  useEffect(() => {
    let timer: number | undefined
    const scheduleNext = (millisecondsSinceMidnight: number) => {
      const offset = millisecondsSinceMidnight % MILLISECONDS_PER_MINUTE
      // The exact minute boundary is still a valid start time.
      const delay = offset === 0 ? 1 : MILLISECONDS_PER_MINUTE - offset + 1
      timer = window.setTimeout(update, delay)
    }
    const update = () => {
      window.clearTimeout(timer)
      const next = getRoomClock(new Date())
      setClock(next)
      scheduleNext(next.millisecondsSinceMidnight)
    }
    update()
    window.addEventListener('focus', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  return clock
}
