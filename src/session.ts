import { ref } from 'vue'
import { apiRequest, isUnreachable } from '@/api/http'

export interface AuthUser {
  email: string
  fullName: string
  roles: string[]
  organizationName: string
}

export interface AuthSession {
  provider?: 'platform'
  accessToken: string
  refreshToken: string
  accessTokenExpiresAt: string
  refreshTokenExpiresAt: string
  user: AuthUser
}

export type SessionTokens = Omit<AuthSession, 'user' | 'provider'>

const SESSION_KEY = 'hodar.session'
const ACCESS_SKEW_MS = 30_000

export const currentUser = ref<AuthUser | null>(null)

let refreshFlight: Promise<AuthSession | null> | null = null
let refreshTimer = 0
let sessionEpoch = 0

function isLive(iso: string | undefined, skew = 0) {
  if (!iso) {
    return false
  }
  const time = Date.parse(iso)
  return Number.isFinite(time) && time - skew > Date.now()
}

function accessSkew(session: AuthSession) {
  return Date.parse(session.refreshTokenExpiresAt) > Date.parse(session.accessTokenExpiresAt) ? ACCESS_SKEW_MS : 0
}

function parseSession(raw: string | null): AuthSession | null {
  if (!raw) {
    return null
  }

  try {
    const session = JSON.parse(raw) as AuthSession
    if (!session.accessToken || (!session.refreshToken && session.provider !== 'platform') || !session.user?.email) {
      return null
    }
    return session
  } catch {
    return null
  }
}

export function readSession(): AuthSession | null {
  const stored = parseSession(localStorage.getItem(SESSION_KEY))
  if (stored) {
    return stored
  }

  const legacy = parseSession(sessionStorage.getItem(SESSION_KEY))
  if (!legacy) {
    return null
  }

  localStorage.setItem(SESSION_KEY, JSON.stringify(legacy))
  sessionStorage.removeItem(SESSION_KEY)
  return legacy
}

export function saveSession(session: AuthSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  sessionStorage.removeItem(SESSION_KEY)
  currentUser.value = session.user
  armRefresh(session)
}

export function clearSession() {
  sessionEpoch += 1
  window.clearTimeout(refreshTimer)
  refreshTimer = 0
  localStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(SESSION_KEY)
  currentUser.value = null
}

function armRefresh(session: AuthSession) {
  window.clearTimeout(refreshTimer)
  const expiresAt = Date.parse(session.accessTokenExpiresAt)
  if (!session.refreshToken) {
    refreshTimer = window.setTimeout(clearSession, Math.max(0, expiresAt - Date.now()))
    return
  }
  const delay = expiresAt - accessSkew(session) - Date.now()
  if (!Number.isFinite(expiresAt)) {
    return
  }

  refreshTimer = window.setTimeout(() => {
    void tickRefresh()
  }, Math.max(1000, delay))
}

async function tickRefresh() {
  try {
    await refreshSession()
  } catch (error) {
    if (isUnreachable(error) && readSession()) {
      refreshTimer = window.setTimeout(() => {
        void tickRefresh()
      }, 15_000)
    }
  }
}

export async function refreshSession(rejectedToken?: string): Promise<AuthSession | null> {
  if (!refreshFlight) {
    const attemptedToken = rejectedToken ?? readSession()?.accessToken
    const epoch = sessionEpoch
    const refresh = () => epoch === sessionEpoch ? runRefresh(attemptedToken) : Promise.resolve(null)
    refreshFlight = (navigator.locks
      ? Promise.resolve(navigator.locks.request('hodar.session.refresh', refresh))
      : refresh()).finally(() => {
      refreshFlight = null
    })
  }

  return refreshFlight
}

async function runRefresh(attemptedToken?: string): Promise<AuthSession | null> {
  const session = readSession()
  const epoch = sessionEpoch
  if (session && session.accessToken !== attemptedToken && isLive(session.accessTokenExpiresAt, accessSkew(session))) {
    currentUser.value = session.user
    armRefresh(session)
    return session
  }
  if (!session || !isLive(session.refreshTokenExpiresAt)) {
    clearSession()
    return null
  }

  try {
    const request = { method: 'POST', body: JSON.stringify({ refreshToken: session.refreshToken }) }
    const next = session.provider === 'platform'
      ? { ...session, ...await apiRequest<SessionTokens>('/api/platform/auth/refresh', request) }
      : await apiRequest<AuthSession>('/api/auth/refresh', request)
    if (epoch !== sessionEpoch || readSession()?.refreshToken !== session.refreshToken) {
      return null
    }
    saveSession(next)
    return next
  } catch (error) {
    if (epoch === sessionEpoch && readSession()?.refreshToken === session.refreshToken && !isUnreachable(error)) {
      clearSession()
    }
    throw error
  }
}

export async function accessToken(): Promise<string | null> {
  const session = readSession()
  if (!session) {
    return null
  }

  if (isLive(session.accessTokenExpiresAt, accessSkew(session))) {
    currentUser.value = session.user
    return session.accessToken
  }

  if (!isLive(session.refreshTokenExpiresAt)) {
    clearSession()
    return null
  }

  const next = await refreshSession()
  return next?.accessToken ?? null
}

export async function restoreSession(): Promise<boolean> {
  const session = readSession()
  if (session?.provider === 'platform' && !session.refreshToken) {
    if (!isLive(session.accessTokenExpiresAt)) {
      clearSession()
      return false
    }
    currentUser.value = session.user
    armRefresh(session)
    return true
  }
  if (!session || !isLive(session.refreshTokenExpiresAt)) {
    if (session) {
      clearSession()
    }
    return false
  }

  currentUser.value = session.user
  armRefresh(session)

  if (isLive(session.accessTokenExpiresAt, accessSkew(session))) {
    return true
  }

  try {
    await refreshSession()
    return Boolean(readSession())
  } catch (error) {
    if (isUnreachable(error) && isLive(readSession()?.refreshTokenExpiresAt)) {
      return true
    }
    return false
  }
}

export async function logout() {
  const session = readSession()
  clearSession()

  if (!session?.refreshToken || session.provider === 'platform') {
    return
  }

  try {
    await apiRequest(
      '/api/auth/logout',
      {
        method: 'POST',
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      },
      { auth: false },
    )
  } catch {
    // Сессия на клиенте уже закрыта. Повторный выход остаётся безопасным.
  }
}
