export type CabinetId = 'admin' | 'organization'

const PLATFORM_ADMIN_ROLE = 'администратор платформы'
const ORGANIZATION_MANAGER_ROLE = 'руководитель организации'

export function cabinetFor(roles: string[] | undefined): CabinetId | null {
  const names = (roles ?? []).map((role) => role.trim().toLowerCase())
  if (names.includes(PLATFORM_ADMIN_ROLE)) {
    return 'admin'
  }
  if (names.includes(ORGANIZATION_MANAGER_ROLE)) {
    return 'organization'
  }
  return null
}
