export interface HttpErrorBody {
  code: string
  message: string
  fieldErrors?: Record<string, string>
}

export class HttpError extends Error {
  constructor(
    message: string,
    readonly kind: 'http' | 'network' | 'invalid_response',
    readonly code: string,
    readonly status?: number,
    readonly fieldErrors?: Record<string, string>,
    cause?: unknown,
  ) {
    super(message, { cause })
    this.name = 'HttpError'
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  signal?: AbortSignal
  body?: object
}

type Decoder<T> = (value: unknown) => T | undefined

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function readErrorBody(value: unknown): HttpErrorBody | undefined {
  if (
    !isRecord(value) ||
    typeof value.code !== 'string' ||
    typeof value.message !== 'string'
  ) {
    return undefined
  }

  const { code, message, fieldErrors } = value
  if (
    isRecord(fieldErrors) &&
    Object.values(fieldErrors).every((error) => typeof error === 'string')
  ) {
    return { code, message, fieldErrors: fieldErrors as Record<string, string> }
  }

  return { code, message }
}

function rethrowAbort(error: unknown, signal: AbortSignal | undefined): void {
  if (
    signal?.aborted ||
    (error instanceof Error && error.name === 'AbortError')
  ) {
    throw error
  }
}

export function request<T>(
  url: string,
  options: RequestOptions & { decode: Decoder<T> },
): Promise<T>
export function request(
  url: string,
  options: RequestOptions & { method: 'DELETE' },
): Promise<void>
export async function request<T>(
  url: string,
  {
    method = 'GET',
    signal,
    body,
    decode,
  }: RequestOptions & { decode?: Decoder<T> },
): Promise<T | void> {
  const headers = new Headers({ Accept: 'application/json' })
  const init: RequestInit = { method, headers }
  if (signal) {
    init.signal = signal
  }
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json')
    init.body = JSON.stringify(body)
  }

  let response: Response
  try {
    response = await fetch(url, init)
  } catch (error) {
    rethrowAbort(error, signal)
    throw new HttpError(
      'The API could not be reached.',
      'network',
      'NETWORK_ERROR',
      undefined,
      undefined,
      error,
    )
  }

  if (response.status === 204 && !decode) {
    return
  }

  let data: unknown
  if (response.status !== 204) {
    try {
      data = await response.json()
    } catch (error) {
      rethrowAbort(error, signal)
      if (response.ok) {
        throw new HttpError(
          'The API returned invalid JSON.',
          'invalid_response',
          'INVALID_RESPONSE',
          response.status,
          undefined,
          error,
        )
      }
    }
  }

  if (!response.ok) {
    const error = readErrorBody(data)
    throw new HttpError(
      error?.message ?? `The API returned HTTP ${response.status}.`,
      'http',
      error?.code ?? 'HTTP_ERROR',
      response.status,
      error?.fieldErrors,
    )
  }

  const decoded = decode?.(data)
  if (decoded === undefined) {
    throw new HttpError(
      'The API returned an unexpected response.',
      'invalid_response',
      'INVALID_RESPONSE',
      response.status,
    )
  }
  return decoded
}
