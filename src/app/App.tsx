import { QueryClientProvider } from '@tanstack/react-query'
import { BookingPage } from '../features/bookings/ui/BookingPage'
import { queryClient } from './queryClient'

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BookingPage />
    </QueryClientProvider>
  )
}
