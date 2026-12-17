import { apiRequest, ApiError } from './http'

export interface Customer {
  id: string
  name: string
  legalName?: string | null
  inn?: string | null
  contactEmail?: string | null
  contactPhone?: string | null
  legalAddress?: string | null
  customerType?: { name: string } | null
  timezone: string
  isActive: boolean
}

export interface Plan {
  id: string
  name: string
  description?: string | null
  maxVenues?: number | null
  maxEmployeesPerVenue?: number | null
  maxCameras?: number | null
  videoRetentionDays?: number | null
  price: number
  currency: string
  durationDays: number
  isActive: boolean
}

export interface CatalogEntry {
  id: string
  name: string
  status: string
  externalModelId: string
}

export interface CatalogModel extends CatalogEntry {
  purpose?: string | null
  description?: string | null
  syncedAt?: string
  violationTypes?: { externalViolationTypeId: string; name: string; isAvailable?: boolean; supportsTimeRange?: boolean }[]
}

export interface PlanModel {
  id: string
  createdAt: string
  modelCatalogItem: CatalogModel
}

export interface PlanDetail extends Plan {
  models: PlanModel[]
}

export interface License {
  id: string
  customer: Customer
  licensePlan: Plan
  licenseNumber: string
  issuerServiceRef?: string | null
  status: 'issued' | 'suspended' | 'revoked'
  startsAt: string
  expiresAt: string
  issuedAt: string
  revokedAt?: string | null
}

type CustomerInput = Omit<Partial<Customer>, 'id' | 'customerType'> & { name: string; customerTypeId?: string }
type Limits = { maxVenues: number; maxEmployeesPerVenue: number }
type PlanInput = Omit<Plan, 'id' | 'currency'> & Limits & { currency?: string }
type LicenseInput = { customerId: string; licensePlanId: string; startsAt?: string; issuerServiceRef?: string }
export type LicenseAction = 'suspend' | 'resume' | 'revoke'

function request<T>(path: string, method = 'GET', body?: object) {
  return apiRequest<T>('/api/platform/' + path, { method, body: body && JSON.stringify(body) }, { auth: true, preserveServiceError: true })
}

export const platform = {
  customers: () => request<Customer[]>('customers'),
  customer: (id: string) => request<Customer>('customers/' + id),
  createCustomer: (body: CustomerInput) => request<Customer>('customers', 'POST', body),
  provision: (id: string, body: { managerEmail: string; managerFullName: string }) =>
    request<{ provisioned: true }>(`customers/${id}/provision`, 'POST', body),
  plans: () => request<Plan[]>('license-plans'),
  plan: async (id: string) => {
    const plan = await request<PlanDetail>('license-plans/' + id)
    return { ...plan, models: [...plan.models].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)) }
  },
  createPlan: (body: PlanInput) => request<Plan>('license-plans', 'POST', body),
  updateLimits: (id: string, body: Limits) => request<Plan>(`license-plans/${id}/limits`, 'PATCH', body),
  catalog: () => request<CatalogEntry[]>('model-catalog'),
  attach: (id: string, modelCatalogItemId: string) =>
    request<PlanModel>(`license-plans/${id}/models`, 'POST', { modelCatalogItemId }),
  check: (id: string, modelCatalogItemId: string) =>
    request<boolean>(`license-plans/${id}/models/${modelCatalogItemId}/check`),
  licenses: () => request<License[]>('licenses'),
  license: (id: string) => request<License>('licenses/' + id),
  issue: (body: LicenseInput) => request<License>('licenses', 'POST', body),
  changeLicense: (id: string, action: LicenseAction) => request<License>(`licenses/${id}/${action}`, 'PATCH'),
}

const messages: Record<string, string> = {
  'Customer not found': 'Организация не найдена.',
  'Customer type not found': 'Тип организации не найден. Проверьте UUID.',
  'Customer is not active': 'Организация неактивна.',
  'License plan not found': 'Тариф не найден.',
  'License plan is not active': 'Тариф неактивен.',
  'Model catalog item not found': 'Комплекс больше недоступен в каталоге.',
  'Model is not active': 'Комплекс неактивен.',
  'License plan does not have active models': 'Подключите к тарифу активную модель перед выпуском лицензии.',
  'Customer already has an overlapping license': 'У организации уже есть лицензия на часть выбранного периода.',
  'Customer does not have access to the product': 'Для приглашения нужна действующая лицензия с активной моделью.',
  'User email is already registered': 'Пользователь с таким email уже зарегистрирован.',
  'Client space exists without a manager': 'Клиентское пространство создано без руководителя.',
  'Client space belongs to another manager': 'У организации уже указан руководитель с другим email.',
  'Organization manager must have exactly one role': 'Не удалось назначить роль руководителя. Проверьте его текущие права.',
  'Unable to send user invitation': 'Не удалось отправить письмо. Повторите отправку позже.',
  'License not found': 'Лицензия не найдена.',
  'Revoked license cannot be suspended': 'Отозванную лицензию нельзя приостановить.',
  'Revoked license cannot be resumed': 'Отозванную лицензию нельзя возобновить.',
  'Expired license cannot be resumed': 'Срок действия лицензии истёк.',
}

export function platformError(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) return fallback
  if (messages[error.message]) return messages[error.message]
  return /[а-яё]/i.test(error.message) ? error.message : fallback
}
