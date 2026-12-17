import { accessToken, refreshSession } from '@/session'

export const NETWORK_MESSAGE =
  'Похоже, сеть нестабильна. Перезагрузите подключение и попробуйте ещё раз.'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

type RequestOptions = {
  auth?: boolean
  retried?: boolean
  preserveServiceError?: boolean
}

export function isUnreachable(error: unknown) {
  return (
    error instanceof ApiError &&
    (error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504)
  )
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  options: RequestOptions = {},
): Promise<T> {
  const headers = new Headers(init.headers)

  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  if (options.auth) {
    const token = await accessToken()
    if (!token) {
      throw new ApiError(401, 'Authentication required')
    }
    headers.set('Authorization', `Bearer ${token}`)
  }

  let response: Response

  try {
    response = await fetch(path, {
      ...init,
      headers,
    })
  } catch {
    throw new ApiError(0, NETWORK_MESSAGE)
  }

  if (response.status === 401 && options.auth && !options.retried) {
    try {
      const next = await refreshSession(headers.get('Authorization')?.slice('Bearer '.length))
      if (next) {
        return apiRequest<T>(path, init, { ...options, retried: true })
      }
    } catch (error) {
      if (isUnreachable(error)) {
        throw error
      }
    }
  }

  if (!options.preserveServiceError && (response.status === 502 || response.status === 503 || response.status === 504)) {
    throw new ApiError(response.status, NETWORK_MESSAGE)
  }

  if (!response.ok) {
    let message = 'Сервис временно недоступен'
    let parsed = false

    try {
      const body = (await response.json()) as { message?: string | string[] }
      parsed = true
      if (typeof body.message === 'string') {
        message = body.message
      } else if (Array.isArray(body.message)) {
        message = body.message.join(' ')
      }
    } catch {
      parsed = false
    }

    if (!parsed && response.status >= 500) {
      throw new ApiError(0, NETWORK_MESSAGE)
    }

    throw new ApiError(response.status, message)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}
