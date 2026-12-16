import { apiRequest, ApiError, isUnreachable, NETWORK_MESSAGE } from './http'

export interface CustomerType {
  id: string
  code: string
  name: string
  description?: string | null
}

export interface Customer {
  id: string
  customerType?: CustomerType | null
  name: string
  legalName?: string | null
  inn?: string | null
  contactEmail?: string | null
  contactPhone?: string | null
  legalAddress?: string | null
  timezone?: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface CustomerDraft {
  name: string
  legalName?: string
  inn?: string
  contactEmail?: string
  contactPhone?: string
  legalAddress?: string
  timezone?: string
  isActive: boolean
}

export function listCustomers() {
  return apiRequest<Customer[]>('/api/platform/customers', { method: 'GET' }, { auth: true })
}

export function createCustomer(draft: CustomerDraft) {
  return apiRequest<Customer>(
    '/api/platform/customers',
    {
      method: 'POST',
      body: JSON.stringify(draft),
    },
    { auth: true },
  )
}

export interface CatalogModel {
  id: string
  externalModelId: string
  name: string
  purpose?: string | null
  architecture: string
  status: string
  description?: string | null
}

export interface LicensePlan {
  id: string
  name: string
  description?: string | null
  maxCameras?: number | null
  maxVenues?: number | null
  maxEmployeesPerVenue?: number | null
  videoRetentionDays?: number | null
  price: number
  currency: string
  durationDays: number
  isActive: boolean
  models?: { modelCatalogItem?: { id: string; name?: string; purpose?: string | null; status?: string } }[]
}

export interface IssuedLicense {
  id: string
  licenseNumber: string
  status: string
  startsAt: string
  expiresAt: string
  isActive: boolean
  issuerServiceRef?: string | null
  customer: { id: string; name: string }
  licensePlan: { id: string; name: string; durationDays?: number; price?: number }
}

export function listCatalogModels() {
  return apiRequest<CatalogModel[]>('/api/platform/model-catalog', { method: 'GET' }, { auth: true })
}

export function listLicensePlans() {
  return apiRequest<LicensePlan[]>('/api/platform/license-plans', { method: 'GET' }, { auth: true })
}

export interface PlanModelLink {
  id?: string
  modelCatalogItem?: {
    id: string
    name?: string
    purpose?: string | null
    architecture?: string
    status?: string
  }
}

export function listPlanModels(planId: string) {
  return apiRequest<PlanModelLink[]>(`/api/platform/license-plans/${planId}/models`, { method: 'GET' }, { auth: true })
}

export function listLicenses() {
  return apiRequest<IssuedLicense[]>('/api/platform/licenses', { method: 'GET' }, { auth: true })
}

export interface OrganizationActivity {
  provisioned: boolean
  organizationActive: boolean
  accountActive: boolean
  activatedAt: string | null
  lastLoginAt: string | null
  managerName: string | null
  managerEmail: string | null
  venuesTotal: number
  venuesActive: number
  employeesTotal: number
  employeesActive: number
  violationsTotal: number
}

export function customerActivity(id: string) {
  return apiRequest<OrganizationActivity>(`/api/platform/customers/${id}/activity`, { method: 'GET' }, { auth: true })
}

export function updateCustomer(id: string, draft: CustomerDraft) {
  return apiRequest<Customer>(
    `/api/platform/customers/${id}`,
    { method: 'PATCH', body: JSON.stringify(draft) },
    { auth: true },
  )
}

export function syncCatalogModel(body: {
  externalModelId: string
  name: string
  purpose?: string
  architecture: string
  status: string
  description?: string
  syncedAt: string
}) {
  return apiRequest<CatalogModel>(
    '/api/platform/model-catalog',
    { method: 'POST', body: JSON.stringify(body) },
    { auth: true },
  )
}

export function updatePlanLimits(
  id: string,
  body: { maxVenues?: number; maxEmployeesPerVenue?: number },
) {
  return apiRequest<LicensePlan>(
    `/api/platform/license-plans/${id}/limits`,
    { method: 'PATCH', body: JSON.stringify(body) },
    { auth: true },
  )
}

export function createLicensePlan(body: {
  name: string
  description?: string
  maxVenues: number
  maxEmployeesPerVenue: number
  price: number
  currency: string
  durationDays: number
  isActive: boolean
}) {
  return apiRequest<LicensePlan>(
    '/api/platform/license-plans',
    { method: 'POST', body: JSON.stringify(body) },
    { auth: true },
  )
}

export function allowPlanModel(planId: string, modelCatalogItemId: string) {
  return apiRequest(
    `/api/platform/license-plans/${planId}/models`,
    { method: 'POST', body: JSON.stringify({ modelCatalogItemId }) },
    { auth: true },
  )
}

export function suspendLicense(id: string) {
  return apiRequest<IssuedLicense>(`/api/platform/licenses/${id}/suspend`, { method: 'PATCH' }, { auth: true })
}

export function resumeLicense(id: string) {
  return apiRequest<IssuedLicense>(`/api/platform/licenses/${id}/resume`, { method: 'PATCH' }, { auth: true })
}

export function createLicense(body: {
  customerId: string
  licensePlanId: string
  issuerServiceRef?: string
  startsAt?: string
}) {
  return apiRequest<IssuedLicense>(
    '/api/platform/licenses',
    { method: 'POST', body: JSON.stringify(body) },
    { auth: true },
  )
}

export function provisionCustomer(customerId: string, managerEmail: string, managerFullName: string) {
  return apiRequest<{ provisioned: true }>(
    `/api/platform/customers/${customerId}/provision`,
    {
      method: 'POST',
      body: JSON.stringify({ managerEmail, managerFullName }),
    },
    { auth: true },
  )
}

export function customerErrorText(error: unknown) {
  if (isUnreachable(error)) {
    return NETWORK_MESSAGE
  }

  if (!(error instanceof ApiError)) {
    return 'Не удалось сохранить клиента. Попробуйте ещё раз.'
  }

  const text = error.message.toLowerCase()

  if (error.status === 404 || text.includes('customer type')) {
    return 'Такой тип клиента не найден.'
  }

  if (error.status === 400) {
    if (text.includes('email')) {
      return 'Укажите почту в виде name@company.ru.'
    }
    if (text.includes('uuid')) {
      return 'Тип клиента указан неверно.'
    }
    if (text.includes('boolean') || text.includes('isactive')) {
      return 'Статус клиента указан неверно.'
    }
    if (text.includes('longer') || text.includes('maxlength') || text.includes('shorter than')) {
      return 'Одно из полей длиннее, чем принимает сервер.'
    }
    return 'Проверьте поля и попробуйте ещё раз.'
  }

  return 'Не удалось сохранить клиента. Попробуйте ещё раз.'
}
