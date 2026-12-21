import { QueryClient } from '@tanstack/react-query'
import { HttpError } from '../shared/http'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: 'always',
      staleTime: 20_000,
      retry: (count, error) =>
        count === 0 &&
        error instanceof HttpError &&
        (error.kind === 'network' || (error.status ?? 0) >= 500),
      retryDelay: 700,
    },
    mutations: { retry: false, networkMode: 'always' },
  },
})
