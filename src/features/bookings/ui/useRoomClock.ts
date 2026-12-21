import { useEffect, useState } from 'react'
import { getRoomClock } from '../domain/time'

export function useRoomClock() {
  const [clock, setClock] = useState(() => getRoomClock(new Date()))

  useEffect(() => {
    const update = () => setClock(getRoomClock(new Date()))
    const timer = window.setInterval(update, 1_000)
    window.addEventListener('focus', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  return clock
}
