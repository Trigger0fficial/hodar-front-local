import { ApiError, apiRequest } from './http'
import type { AuthSession } from '@/session'

export type { AuthSession, AuthUser } from '@/session'

export function acceptInvitation(token: string, password: string) {
  return apiRequest<{ activated: boolean; email: string }>('/api/auth/invitations/accept', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  })
}

export function login(email: string, password: string) {
  return apiRequest<AuthSession>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export async function loginToCabinet(email: string, password: string): Promise<AuthSession> {
  // Organization accounts use the client login. Platform access is issued by a separate endpoint.
  try {
    return await login(email, password)
  } catch (error) {
    if (!(error instanceof ApiError) || ![400, 401, 403, 404].includes(error.status)) throw error
  }

  const session = await apiRequest<Pick<AuthSession, 'accessToken' | 'accessTokenExpiresAt'>>(
    '/api/platform/auth/login',
    { method: 'POST', body: JSON.stringify({ email, password }) },
  )
  return {
    ...session,
    provider: 'platform',
    refreshToken: '',
    refreshTokenExpiresAt: '',
    user: { email, fullName: 'Администратор платформы', roles: ['Администратор платформы'], organizationName: '' },
  }
}
