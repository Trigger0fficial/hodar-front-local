import { listCustomers } from './customers'
import { ApiError, apiRequest, isUnreachable, NETWORK_MESSAGE } from './http'
import { currentUser } from '@/session'

export interface Venue {
  id: string
  externalVenueId: string
  name: string
  address: string | null
  timezone: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface StructureItem {
  id: string
  name: string
  description: string | null
  venue: { id: string; name: string }
  createdAt: string
  updatedAt: string
}

export const permissionResources = ['violations'] as const
export const permissionActions = ['view', 'create', 'update', 'delete'] as const
export const permissionScopes = ['none', 'own', 'department', 'venue', 'organization'] as const

export type PermissionResource = (typeof permissionResources)[number]
export type PermissionAction = (typeof permissionActions)[number]
export type PermissionScope = (typeof permissionScopes)[number]

export interface RolePermission {
  resource: PermissionResource
  action: PermissionAction
  scope: PermissionScope
}

export interface OrgRole {
  id: string
  name: string
  description: string | null
  isProtected: boolean
  assignedUsersCount: number
  permissions: RolePermission[]
}

export function emptyPermissions(): RolePermission[] {
  return permissionResources.flatMap((resource) =>
    permissionActions.map((action) => ({
      resource,
      action,
      scope: 'none' as const,
    })),
  )
}

export interface Employee {
  id: string
  email: string
  fullName: string
  isActive: boolean
  venue: { id: string; name: string }
  department: { id: string; name: string }
  position: { id: string; name: string }
  roles: { id: string; name: string; isProtected: boolean }[]
  violationsCount: number
  createdAt: string
  updatedAt: string
}

export interface EmployeePage {
  items: Employee[]
  page: number
  limit: number
  total: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

function authGet<T>(path: string) {
  return apiRequest<T>(path, { method: 'GET' }, { auth: true })
}

function authSend<T>(path: string, method: string, body?: unknown) {
  return apiRequest<T>(
    path,
    { method, body: body === undefined ? undefined : JSON.stringify(body) },
    { auth: true },
  )
}

export function listVenues() {
  return authGet<Venue[]>('/api/organization/venues')
}

export function createVenue(body: {
  externalVenueId: string
  name: string
  address?: string
  timezone?: string
}) {
  return authSend<Venue>('/api/organization/venues', 'POST', body)
}

export function updateVenue(
  id: string,
  body: { name?: string; address?: string; timezone?: string },
) {
  return authSend<Venue>(`/api/organization/venues/${id}`, 'PATCH', body)
}

export function activateVenue(id: string) {
  return authSend<Venue>(`/api/organization/venues/${id}/activate`, 'PATCH')
}

export function deactivateVenue(id: string) {
  return authSend<Venue>(`/api/organization/venues/${id}/deactivate`, 'PATCH')
}

export function listDepartments(venueId: string) {
  return authGet<StructureItem[]>(`/api/organization/venues/${venueId}/departments`)
}

export function createDepartment(venueId: string, body: { name: string; description?: string }) {
  return authSend<StructureItem>(`/api/organization/venues/${venueId}/departments`, 'POST', body)
}

export function updateDepartment(
  venueId: string,
  id: string,
  body: { name?: string; description?: string },
) {
  return authSend<StructureItem>(`/api/organization/venues/${venueId}/departments/${id}`, 'PATCH', body)
}

export function deleteDepartment(venueId: string, id: string) {
  return authSend<{ deleted: true }>(`/api/organization/venues/${venueId}/departments/${id}`, 'DELETE')
}

export function listPositions(venueId: string) {
  return authGet<StructureItem[]>(`/api/organization/venues/${venueId}/positions`)
}

export function createPosition(venueId: string, body: { name: string; description?: string }) {
  return authSend<StructureItem>(`/api/organization/venues/${venueId}/positions`, 'POST', body)
}

export function updatePosition(
  venueId: string,
  id: string,
  body: { name?: string; description?: string },
) {
  return authSend<StructureItem>(`/api/organization/venues/${venueId}/positions/${id}`, 'PATCH', body)
}

export function deletePosition(venueId: string, id: string) {
  return authSend<{ deleted: true }>(`/api/organization/venues/${venueId}/positions/${id}`, 'DELETE')
}

export function listRoles() {
  return authGet<OrgRole[]>('/api/organization/roles')
}

export function createRole(body: { name: string; description?: string }) {
  return authSend<OrgRole>('/api/organization/roles', 'POST', body)
}

export function updateRole(id: string, body: { name?: string; description?: string }) {
  return authSend<OrgRole>(`/api/organization/roles/${id}`, 'PATCH', body)
}

export function deleteRole(id: string) {
  return authSend<{ deleted: true }>(`/api/organization/roles/${id}`, 'DELETE')
}

export function updateRolePermissions(id: string, permissions: RolePermission[]) {
  return authSend<OrgRole>(`/api/organization/roles/${id}/permissions`, 'PUT', { permissions })
}

export function listEmployees(page = 1, venueId?: string, roleId?: string) {
  const query = new URLSearchParams({
    page: String(page),
    limit: '100',
    sortBy: 'fullName',
    sortOrder: 'ASC',
  })
  if (venueId) query.set('venueId', venueId)
  if (roleId) query.set('roleId', roleId)
  return authGet<EmployeePage>(`/api/organization/employees?${query}`)
}

export function countEmployees(venueId: string) {
  const query = new URLSearchParams({
    page: '1',
    limit: '1',
    sortBy: 'fullName',
    sortOrder: 'ASC',
    venueId,
  })
  return authGet<EmployeePage>(`/api/organization/employees?${query}`).then((page) => page.total)
}

export interface TariffLimits {
  maxVenues: number | null
  maxEmployeesPerVenue: number | null
}

export async function tariffLimits(): Promise<TariffLimits> {
  const empty: TariffLimits = { maxVenues: null, maxEmployeesPerVenue: null }
  try {
    const [customers, licenses] = await Promise.all([
      listCustomers(),
      apiRequest<
        Array<{
          isActive: boolean
          customer?: { id: string; name: string; contactEmail?: string | null }
          licensePlan?: { maxVenues?: number | null; maxEmployeesPerVenue?: number | null }
        }>
      >('/api/platform/licenses', { method: 'GET' }, { auth: true }),
    ])
    const email = currentUser.value?.email.trim().toLowerCase()
    const orgName = currentUser.value?.organizationName.trim()
    const customer =
      customers.find((item) => item.contactEmail?.trim().toLowerCase() === email) ??
      customers.find((item) => orgName && item.name === orgName)
    if (!customer) return empty
    const own = licenses.filter((item) => item.customer?.id === customer.id)
    const license = own.find((item) => item.isActive) ?? own[0]
    const plan = license?.licensePlan
    return {
      maxVenues: typeof plan?.maxVenues === 'number' ? plan.maxVenues : null,
      maxEmployeesPerVenue: typeof plan?.maxEmployeesPerVenue === 'number' ? plan.maxEmployeesPerVenue : null,
    }
  } catch {
    return empty
  }
}

export function createEmployee(body: {
  email: string
  fullName: string
  venueId: string
  departmentId: string
  positionId: string
  roleIds: string[]
}) {
  return authSend<Employee>('/api/organization/employees', 'POST', body)
}

export function updateEmployee(
  id: string,
  body: {
    fullName?: string
    venueId?: string
    departmentId?: string
    positionId?: string
    roleIds?: string[]
  },
) {
  return authSend<Employee>(`/api/organization/employees/${id}`, 'PATCH', body)
}

export function activateEmployee(id: string) {
  return authSend<Employee>(`/api/organization/employees/${id}/activate`, 'PATCH')
}

export function deactivateEmployee(id: string) {
  return authSend<Employee>(`/api/organization/employees/${id}/deactivate`, 'PATCH')
}

export function resendEmployeeInvitation(id: string) {
  return authSend<{ sent: true }>(`/api/organization/employees/${id}/invitations`, 'POST')
}

export function deleteEmployee(id: string) {
  return authSend<{ deleted: true }>(`/api/organization/employees/${id}`, 'DELETE')
}

export function organizationError(error: unknown, fallback: string) {
  if (isUnreachable(error)) return NETWORK_MESSAGE
  if (!(error instanceof ApiError)) return fallback
  const text = error.message.toLowerCase()
  if (text.includes('external venue id already')) return 'Такой внешний код заведения уже есть.'
  if (text.includes('license venue limit')) return 'Лимит активных заведений по лицензии исчерпан.'
  if (text.includes('license employee limit')) return 'В этом заведении больше нет мест по лицензии.'
  if (text.includes('venue name is required')) return 'Укажите название заведения.'
  if (text.includes('external venue id is required')) return 'Укажите внешний код заведения.'
  if (text.includes('no venue changes')) return 'Нет изменений для сохранения.'
  if (text.includes('active venue not found')) return 'Активное заведение не найдено.'
  if (text.includes('venue not found')) return 'Заведение не найдено.'
  if (text.includes('department name already')) return 'Отдел с таким названием уже есть в заведении.'
  if (text.includes('position name already')) return 'Должность с таким названием уже есть в заведении.'
  if (text.includes('department name is required')) return 'Укажите название отдела.'
  if (text.includes('position name is required')) return 'Укажите название должности.'
  if (text.includes('no department changes') || text.includes('no position changes')) {
    return 'Нет изменений для сохранения.'
  }
  if (text.includes('assigned department cannot')) return 'Отдел назначен сотрудникам, удалить его нельзя.'
  if (text.includes('assigned position cannot')) return 'Должность назначена сотрудникам, удалить её нельзя.'
  if (text.includes('user email is already')) return 'Эта почта уже занята.'
  if (text.includes('employee full name is required')) return 'Укажите ФИО сотрудника.'
  if (text.includes('department and position are required')) return 'При смене заведения укажите отдел и должность.'
  if (text.includes('protected role cannot be assigned')) return 'Роль руководителя нельзя назначить сотруднику.'
  if (text.includes('protected manager cannot be changed')) return 'Руководителя нельзя изменить как сотрудника.'
  if (text.includes('protected manager cannot be deleted')) return 'Руководителя нельзя удалить.'
  if (text.includes('protected manager status')) return 'Статус руководителя нельзя изменить.'
  if (text.includes('protected manager cannot receive')) return 'Руководителю нельзя отправить приглашение сотрудника.'
  if (text.includes('active employee does not require')) return 'Сотрудник уже активирован, приглашение не нужно.'
  if (text.includes('pending employee must accept')) return 'Сначала сотрудник должен принять приглашение.'
  if (text.includes('unable to send employee invitation')) return 'Приглашение не отправилось. Повторите отправку.'
  if (text.includes('one or more roles not found')) return 'Одна из ролей не найдена.'
  if (text.includes('role name already')) return 'Роль с таким названием уже есть.'
  if (text.includes('role name is required')) return 'Укажите название роли.'
  if (text.includes('no role changes')) return 'Нет изменений для сохранения.'
  if (text.includes('protected role permissions cannot')) return 'Права системной роли нельзя изменить.'
  if (text.includes('protected role cannot be deleted')) return 'Системную роль нельзя удалить.'
  if (text.includes('protected role assignments cannot')) return 'Назначение системной роли нельзя изменить.'
  if (text.includes('assigned role cannot be deleted')) return 'Роль назначена сотрудникам, удалить её нельзя.'
  if (text.includes('permission list contains duplicates')) return 'В списке прав есть повторы.'
  if (text.includes('employee must have at least one role')) return 'У сотрудника должна остаться хотя бы одна роль.'
  if (text.includes('inactive employee roles cannot')) return 'Права неактивного сотрудника нельзя изменить.'
  if (text.includes('role not found')) return 'Роль не найдена.'
  if (text.includes('department not found')) return 'Отдел не найден.'
  if (text.includes('position not found')) return 'Должность не найдена.'
  if (text.includes('employee not found')) return 'Сотрудник не найден.'
  if (text.includes('employee cannot be deleted')) return 'Сотрудника нельзя удалить: на него ссылаются другие данные.'
  if (text.includes('no employee changes')) return 'Нет изменений для сохранения.'
  if (text.includes('product access denied')) return 'Доступ организации по лицензии закрыт.'
  if (text.includes('organization manager access')) return 'Нужны права руководителя организации.'
  if (text.includes('organization access denied')) return 'Нет доступа к организации.'
  if (error.status === 400 && text.includes('email')) return 'Укажите почту в виде name@company.ru.'
  if (error.status === 400 && (text.includes('uuid') || text.includes('roleids'))) {
    return 'Выберите заведение, отдел, должность и роль из списка.'
  }
  if (error.status === 400 && (text.includes('longer') || text.includes('maxlength') || text.includes('shorter than'))) {
    return 'Одно из полей длиннее, чем принимает сервер.'
  }
  if (error.status === 400 && text.includes('at least 1')) return 'Назначьте хотя бы одну роль.'
  return fallback
}
