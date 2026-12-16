import type { License } from '@/api/platform'

export const licenseDateFormatter = new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC' })
export const formatLicenseDate = (value: string) => licenseDateFormatter.format(new Date(value))

export function licenseStatus(item?: License) {
  if (item?.status === 'revoked') return { state: 'revoked', label: 'Отозвана' } as const
  if (item && Date.parse(item.expiresAt) <= Date.now()) return { state: 'expired', label: 'Истекла' } as const
  if (item?.status === 'suspended') return { state: 'suspended', label: 'Приостановлена' } as const
  if (item && Date.parse(item.startsAt) > Date.now()) return { state: 'scheduled', label: 'Запланирована' } as const
  return { state: 'active', label: 'Активна' } as const
}

export function licensePeriod(item?: License) {
  return item ? formatLicenseDate(item.startsAt) + ' — ' + formatLicenseDate(item.expiresAt) : '—'
}
