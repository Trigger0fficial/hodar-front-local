import { apiRequest } from './http'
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
