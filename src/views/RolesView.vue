<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Attention, CloseWifi, Down, EveryUser, IdCard, Permissions, Plus, Write } from '@icon-park/vue-next'
import {
  createDepartment,
  createPosition,
  createRole,
  deleteDepartment,
  deletePosition,
  deleteRole,
  emptyPermissions,
  listDepartments,
  listPositions,
  listRoles,
  countEmployees,
  listEmployees,
  listVenues,
  type Employee,
  organizationError,
  permissionActions,
  permissionScopes,
  updateDepartment,
  updatePosition,
  updateRole,
  updateRolePermissions,
  type OrgRole,
  type PermissionAction,
  type PermissionResource,
  type PermissionScope,
  type RolePermission,
  type StructureItem,
  type Venue,
} from '@/api/organization'
import { NETWORK_MESSAGE } from '@/api/http'
import RoleMembersMock from '@/components/RoleMembersMock.vue'
import { PROTECTED_ROLE_NAME, mockEmployees, type StaffGroup, type StaffPerson } from '@/mocks/role-members'
import AppButton from '@/components/ui/AppButton.vue'
import AppDrawer from '@/components/ui/AppDrawer.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextArea from '@/components/ui/AppTextArea.vue'
import AppTextField from '@/components/ui/AppTextField.vue'
import { currentUser } from '@/session'

const router = useRouter()

const actionLabel: Record<PermissionAction, string> = {
  view: 'Просмотр',
  create: 'Создание',
  update: 'Изменение',
  delete: 'Удаление',
}
const scopeLabel: Record<PermissionScope, string> = {
  none: 'Нельзя',
  own: 'Только свои',
  department: 'Свой отдел',
  venue: 'Своё заведение',
  organization: 'Вся организация',
}

const roles = ref<OrgRole[]>([])
const rolesLoading = ref(true)
const rolesError = ref('')
const roleOpen = ref(false)
const rolePane = ref<'rights' | 'people'>('rights')
const roleSelected = ref<VenueRole | null>(null)
const roleEditing = ref(false)
const rolePending = ref(false)
const roleError = ref('')
const roleField = ref('')
const roleName = ref('')
const roleDescription = ref('')
const matrix = ref<RolePermission[]>(emptyPermissions())

const previewIds = ['staff', 'venues', 'shifts', 'cameras'] as const
type PreviewId = (typeof previewIds)[number]
type RightsId = 'violations' | PreviewId

const previewTitles: Record<PreviewId, string> = {
  staff: 'Сотрудники',
  venues: 'Заведения',
  shifts: 'Смены',
  cameras: 'Камеры',
}

function blankPreview(): Record<PermissionAction, PermissionScope> {
  return { view: 'none', create: 'none', update: 'none', delete: 'none' }
}

function blankPreviews(): Record<PreviewId, Record<PermissionAction, PermissionScope>> {
  return {
    staff: blankPreview(),
    venues: blankPreview(),
    shifts: blankPreview(),
    cameras: blankPreview(),
  }
}

interface VenueRole extends OrgRole {
  example: boolean
  preview: Record<PreviewId, Record<PermissionAction, PermissionScope>>
}

interface PageVenue {
  id: string
  name: string
  example: boolean
}

const openRights = ref<RightsId>('violations')
const preview = ref(blankPreviews())
const rightSections = computed(() => [
  { id: 'violations' as const, title: 'Нарушения', test: false },
  ...previewIds.map((id) => ({ id, title: previewTitles[id], test: true })),
])

const roleLocked = computed(() => Boolean(roleSelected.value?.isProtected))
const roleDirty = computed(() => {
  const current = roleSelected.value
  if (!current) return true
  if (current.isProtected) return false
  return (
    roleName.value.trim() !== current.name ||
    roleDescription.value.trim() !== (current.description ?? '') ||
    !sameMatrix(current.permissions, matrix.value)
  )
})

const venues = ref<Venue[]>([])
const exampleVenues = ref<PageVenue[]>([])
const rolesByVenue = ref<Record<string, VenueRole[]>>({})
const extraDepartments = ref<Record<string, StructureItem[]>>({})
const extraPositions = ref<Record<string, StructureItem[]>>({})
const catalogReady = ref(false)
const venueId = ref('')
const venueCounts = ref<Record<string, number>>({})
const copyOpen = ref(false)
const copyFrom = ref('')
const copyTo = ref('')
const copyError = ref('')
const copyNotice = ref('')
const copyPending = ref(false)
const departments = ref<StructureItem[]>([])
const positions = ref<StructureItem[]>([])
const venueEmployees = ref<Employee[]>([])
const roleEmployees = ref<Employee[]>([])
const loading = ref(true)
const structureLoading = ref(false)
const loadError = ref('')
const open = ref(false)
const kind = ref<'department' | 'position'>('department')
const selected = ref<StructureItem | null>(null)
const editing = ref(false)
const pending = ref(false)
const formError = ref('')
const fieldError = ref('')
const name = ref('')
const description = ref('')

const pageVenues = computed<PageVenue[]>(() => [
  ...venues.value.map((venue) => ({ id: venue.id, name: venue.name, example: false })),
  ...exampleVenues.value,
])
const pageVenueOptions = computed(() =>
  pageVenues.value.map((venue) => ({
    value: venue.id,
    label: venue.example ? `${venue.name} · пример` : venue.name,
  })),
)
const currentVenue = computed(() => pageVenues.value.find((venue) => venue.id === venueId.value) ?? null)
const venueRoles = computed(() => rolesByVenue.value[venueId.value] ?? [])
const shownDepartments = computed(() => mergeStructure(departments.value, extraDepartments.value[venueId.value] ?? []))
const shownPositions = computed(() => mergeStructure(positions.value, extraPositions.value[venueId.value] ?? []))
const realPeople = computed(() => {
  const map = new Map<string, Employee>()
  for (const employee of venueEmployees.value) map.set(employee.id, employee)
  for (const employee of roleEmployees.value) map.set(employee.id, employee)
  return [...map.values()]
})
const staffPeople = computed<StaffPerson[]>(() => {
  const real = realPeople.value.map((employee) => ({
    id: employee.id,
    fullName: employee.fullName,
    departmentName: employee.department?.name || 'Без отдела',
    positionName: employee.position?.name || 'Без должности',
    roleNames: employee.roles.map((role) => role.name),
    mock: false,
  }))
  const mocks = mockEmployees.value.map((person) => ({
    id: person.id,
    fullName: person.fullName,
    departmentName: person.departmentName,
    positionName: person.positionName,
    roleNames: person.roleName ? [person.roleName] : [],
    mock: true,
  }))
  return real.length ? [...real, ...mocks] : mocks
})
const staffDepartments = computed(() => staffGroups(shownDepartments.value, 'departmentName'))
const staffPositions = computed(() => staffGroups(shownPositions.value, 'positionName'))
const drawerTitle = computed(() => {
  if (kind.value === 'department') return selected.value ? 'Отдел' : 'Новый отдел'
  return selected.value ? 'Должность' : 'Новая должность'
})

function matrixFrom(permissions: RolePermission[]) {
  const known = new Map(permissions.map((item) => [`${item.resource}:${item.action}`, item.scope]))
  return emptyPermissions().map((item) => ({
    ...item,
    scope: known.get(`${item.resource}:${item.action}`) ?? 'none',
  }))
}

function sameMatrix(permissions: RolePermission[], next: RolePermission[]) {
  const known = new Map(matrixFrom(permissions).map((item) => [`${item.resource}:${item.action}`, item.scope]))
  return next.every((item) => known.get(`${item.resource}:${item.action}`) === item.scope)
}

function scopeOf(resource: PermissionResource, action: PermissionAction) {
  return matrix.value.find((item) => item.resource === resource && item.action === action)?.scope ?? 'none'
}

function setScope(resource: PermissionResource, action: PermissionAction, scope: PermissionScope) {
  if (roleLocked.value) return
  matrix.value = matrix.value.map((item) =>
    item.resource === resource && item.action === action ? { ...item, scope } : item,
  )
}

function accessLabel(role: OrgRole) {
  const items = matrixFrom(role.permissions)
  const allowed = items.filter((item) => item.scope !== 'none')
  if (!allowed.length) return 'Нарушения закрыты'
  if (allowed.length === items.length && allowed.every((item) => item.scope === 'organization')) {
    return 'Нарушения: вся организация'
  }
  return `Нарушения: ${allowed.length} из ${items.length}`
}

function peopleWord(count: number) {
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 === 1 && mod100 !== 11 ? 'сотрудник' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'сотрудника' : 'сотрудников'
}

function peopleLabel(count: number) {
  return `${count} ${peopleWord(count)}`
}

function sectionScopes(id: RightsId) {
  return permissionActions.map((action) => (id === 'violations' ? scopeOf('violations', action) : preview.value[id][action]))
}

function sectionSummary(id: RightsId) {
  const scopes = sectionScopes(id)
  if (scopes.every((scope) => scope === 'none')) return 'Нельзя'
  if (scopes.every((scope) => scope === scopes[0])) return scopeLabel[scopes[0]]
  return 'Разный доступ'
}

function scopeIn(id: RightsId, action: PermissionAction) {
  return id === 'violations' ? scopeOf('violations', action) : preview.value[id][action]
}

function chooseScope(id: RightsId, action: PermissionAction, scope: PermissionScope) {
  if (roleLocked.value || rolePending.value) return
  if (id === 'violations') {
    setScope('violations', action, scope)
    return
  }
  preview.value = {
    ...preview.value,
    [id]: { ...preview.value[id], [action]: scope },
  }
  const current = roleSelected.value
  if (!current) return
  const next = { ...current, preview: copyJson(preview.value) }
  roleSelected.value = next
  rememberRole(next)
}

function isExampleVenue(id: string) {
  return exampleVenues.value.some((venue) => venue.id === id)
}

function copyJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function asVenueRole(role: OrgRole, example = false, rolePreview = blankPreviews()): VenueRole {
  return {
    ...role,
    permissions: role.permissions.map((item) => ({ ...item })),
    example,
    preview: rolePreview,
  }
}

function mergeStructure(primary: StructureItem[], extra: StructureItem[]) {
  const names = new Set(primary.map((item) => item.name.toLowerCase()))
  return [...primary, ...extra.filter((item) => !names.has(item.name.toLowerCase()))]
}

function structureItem(id: string, itemName: string, venue: PageVenue, description: string | null = null): StructureItem {
  return {
    id,
    name: itemName,
    description,
    venue: { id: venue.id, name: venue.name },
    createdAt: '',
    updatedAt: '',
  }
}

function rememberRole(role: VenueRole) {
  const id = venueId.value
  const list = rolesByVenue.value[id] ?? []
  const index = list.findIndex((item) => item.id === role.id)
  rolesByVenue.value = {
    ...rolesByVenue.value,
    [id]: index === -1 ? [...list, role] : list.map((item, itemIndex) => (itemIndex === index ? role : item)),
  }
}

function fillRole(role: VenueRole) {
  roleName.value = role.name
  roleDescription.value = role.description ?? ''
  matrix.value = matrixFrom(role.permissions)
  openRights.value = 'violations'
  preview.value = copyJson(role.preview)
  roleField.value = ''
  roleError.value = ''
}

function openRoleCreate() {
  roleSelected.value = null
  rolePane.value = 'rights'
  roleEditing.value = true
  roleName.value = ''
  roleDescription.value = ''
  matrix.value = emptyPermissions()
  openRights.value = 'violations'
  preview.value = blankPreviews()
  roleField.value = ''
  roleError.value = ''
  roleOpen.value = true
}

function openRole(role: VenueRole) {
  roleSelected.value = role
  rolePane.value = 'rights'
  roleEditing.value = false
  fillRole(role)
  roleOpen.value = true
  void loadRolePeople(role)
}

function validateRole() {
  const text = roleName.value.trim()
  roleField.value = !text
    ? 'Укажите название роли.'
    : text.length > 100
      ? 'Название не длиннее 100 символов.'
      : roleDescription.value.trim().length > 2000
        ? 'Описание не длиннее 2000 символов.'
        : ''
  return !roleField.value
}

async function loadRoles() {
  rolesLoading.value = true
  rolesError.value = ''
  try {
    roles.value = await listRoles()
  } catch (error) {
    rolesError.value = organizationError(error, 'Не удалось загрузить роли.')
  } finally {
    rolesLoading.value = false
    settleCatalog()
  }
}

async function saveRole() {
  if (roleLocked.value || !validateRole()) return
  if (roleSelected.value && !roleDirty.value) {
    roleError.value = 'Нет изменений для сохранения.'
    return
  }
  rolePending.value = true
  roleError.value = ''
  const nextName = roleName.value.trim()
  const nextDescription = roleDescription.value.trim()
  const local = isExampleVenue(venueId.value) || Boolean(roleSelected.value?.example)
  if (local) {
    const current = roleSelected.value
    const next = asVenueRole(
      {
        id: current?.id ?? `example-role-${crypto.randomUUID()}`,
        name: nextName,
        description: nextDescription || null,
        isProtected: false,
        assignedUsersCount: current?.assignedUsersCount ?? 0,
        permissions: matrix.value.map((item) => ({ ...item })),
      },
      true,
      copyJson(preview.value),
    )
    rememberRole(next)
    roleSelected.value = next
    roleEditing.value = false
    fillRole(next)
    rolePending.value = false
    return
  }
  try {
    let saved: OrgRole
    const current = roleSelected.value
    if (!current) {
      saved = await createRole({
        name: nextName,
        description: nextDescription || undefined,
      })
      saved = await updateRolePermissions(saved.id, matrix.value)
    } else {
      saved = current
      const nameChanged = nextName !== current.name
      const descriptionChanged = nextDescription !== (current.description ?? '')
      if (nameChanged || descriptionChanged) {
        saved = await updateRole(current.id, {
          ...(nameChanged ? { name: nextName } : {}),
          ...(descriptionChanged ? { description: nextDescription } : {}),
        })
      }
      if (!sameMatrix(saved.permissions, matrix.value)) {
        saved = await updateRolePermissions(saved.id, matrix.value)
      }
    }
    const stored = asVenueRole(saved, false, copyJson(preview.value))
    roleSelected.value = stored
    roleEditing.value = false
    fillRole(stored)
    rememberRole(stored)
  } catch (error) {
    roleError.value = organizationError(error, 'Не удалось сохранить роль.')
  } finally {
    rolePending.value = false
  }
}

async function removeRole() {
  if (!roleSelected.value || rolePending.value) return
  if (isExampleVenue(venueId.value) || roleSelected.value.example) {
    const id = venueId.value
    rolesByVenue.value = {
      ...rolesByVenue.value,
      [id]: (rolesByVenue.value[id] ?? []).filter((item) => item.id !== roleSelected.value?.id),
    }
    roleOpen.value = false
    return
  }
  rolePending.value = true
  roleError.value = ''
  try {
    await deleteRole(roleSelected.value.id)
    const id = venueId.value
    rolesByVenue.value = {
      ...rolesByVenue.value,
      [id]: (rolesByVenue.value[id] ?? []).filter((item) => item.id !== roleSelected.value?.id),
    }
    roleOpen.value = false
  } catch (error) {
    roleError.value = organizationError(error, 'Не удалось удалить роль.')
  } finally {
    rolePending.value = false
  }
}

function resetForm() {
  name.value = ''
  description.value = ''
  fieldError.value = ''
  formError.value = ''
}

function fill(item: StructureItem) {
  name.value = item.name
  description.value = item.description ?? ''
  fieldError.value = ''
  formError.value = ''
}

async function loadVenues() {
  loading.value = true
  loadError.value = ''
  try {
    venues.value = await listVenues()
  } catch (error) {
    loadError.value = organizationError(error, 'Не удалось загрузить заведения.')
  } finally {
    loading.value = false
    settleCatalog()
  }
}

function settleCatalog() {
  if (rolesLoading.value || loading.value || catalogReady.value) return
  catalogReady.value = true
  const examples: PageVenue[] = []
  if (!venues.value.length) examples.push({ id: 'example-hall', name: 'Центральный зал', example: true })
  if (venues.value.length + examples.length < 2) examples.push({ id: 'example-embankment', name: 'Набережная', example: true })
  exampleVenues.value = examples
  const pages: PageVenue[] = [
    ...venues.value.map((venue) => ({ id: venue.id, name: venue.name, example: false })),
    ...examples,
  ]
  const bundles: Record<string, VenueRole[]> = {}
  pages.forEach((venue, index) => {
    bundles[venue.id] = index === 0 ? roles.value.map((role) => asVenueRole(role)) : []
  })
  rolesByVenue.value = bundles
  const hall = examples.find((venue) => venue.id === 'example-hall')
  if (hall) {
    const people = mockEmployees.value.filter((person) => person.venueName === hall.name)
    const departments = [...new Set(people.map((person) => person.departmentName))]
    const positions = [...new Set(people.map((person) => person.positionName))]
    extraDepartments.value = {
      ...extraDepartments.value,
      [hall.id]: departments.map((itemName) => structureItem(`example-dept-${itemName}`, itemName, hall)),
    }
    extraPositions.value = {
      ...extraPositions.value,
      [hall.id]: positions.map((itemName) => structureItem(`example-pos-${itemName}`, itemName, hall)),
    }
  }
  venueId.value = pages[0]?.id ?? ''
  void loadVenueCounts(pages)
}

async function loadVenueCounts(pages: PageVenue[]) {
  const counts: Record<string, number> = {}
  await Promise.all(
    pages.map(async (venue) => {
      if (venue.example) {
        counts[venue.id] = mockEmployees.value.filter((person) => person.venueName === venue.name).length
        return
      }
      try {
        counts[venue.id] = await countEmployees(venue.id)
      } catch {
        counts[venue.id] = mockEmployees.value.filter((person) => person.venueName === venue.name).length
      }
    }),
  )
  venueCounts.value = counts
}

function staffGroups(items: StructureItem[], key: 'departmentName' | 'positionName'): StaffGroup[] {
  const catalog = items.map((item) => ({
    name: item.name,
    mock: isExampleVenue(venueId.value) || item.id.startsWith('example-') || item.id.startsWith('copy-'),
  }))
  const seen = new Set(catalog.map((item) => item.name.toLowerCase()))
  const fromPeople = [
    ...new Set(
      realPeople.value
        .map((employee) => (key === 'departmentName' ? employee.department?.name : employee.position?.name) || '')
        .filter((name) => name && !seen.has(name.toLowerCase())),
    ),
  ]
  for (const name of fromPeople) seen.add(name.toLowerCase())
  const mocks = [...new Set(mockEmployees.value.map((person) => person[key]))].filter((name) => !seen.has(name.toLowerCase()))
  const merged = [
    ...catalog,
    ...fromPeople.map((name) => ({ name, mock: false })),
    ...mocks.map((name) => ({ name, mock: true })),
  ]
  if (!merged.some((item) => !item.mock)) return merged.map((item) => ({ name: item.name, mock: true }))
  return merged
}

async function readEmployees(venue?: string, role?: string) {
  const items: Employee[] = []
  let page = 1
  let hasNext = true
  while (hasNext && page <= 5) {
    const result = await listEmployees(page, venue, role)
    items.push(...result.items)
    hasNext = result.hasNextPage
    page += 1
  }
  return items
}

async function loadVenuePeople(id: string) {
  if (!id || isExampleVenue(id)) {
    venueEmployees.value = []
    return
  }
  try {
    venueEmployees.value = await readEmployees(id)
  } catch {
    venueEmployees.value = []
  }
}

async function loadRolePeople(role: VenueRole) {
  if (role.example || role.id.startsWith('example-') || role.id.startsWith('copy-')) {
    roleEmployees.value = []
    return
  }
  try {
    roleEmployees.value = await readEmployees(undefined, role.id)
  } catch {
    roleEmployees.value = []
  }
}

async function loadStructure(id: string) {
  if (!id || isExampleVenue(id)) {
    departments.value = []
    positions.value = []
    structureLoading.value = false
    return
  }
  structureLoading.value = true
  loadError.value = ''
  try {
    const [departmentList, positionList] = await Promise.all([listDepartments(id), listPositions(id)])
    departments.value = departmentList
    positions.value = positionList
  } catch (error) {
    loadError.value = organizationError(error, 'Не удалось загрузить отделы и должности.')
  } finally {
    structureLoading.value = false
  }
}

function openCreate(next: 'department' | 'position') {
  kind.value = next
  selected.value = null
  editing.value = true
  resetForm()
  open.value = true
}

function openItem(next: 'department' | 'position', item: StructureItem) {
  kind.value = next
  selected.value = item
  editing.value = false
  fill(item)
  open.value = true
}

function validate() {
  const text = name.value.trim()
  fieldError.value = !text
    ? kind.value === 'department'
      ? 'Укажите название отдела.'
      : 'Укажите название должности.'
    : text.length > 255
      ? 'Название не длиннее 255 символов.'
      : description.value.trim().length > 2000
        ? 'Описание не длиннее 2000 символов.'
        : ''
  return !fieldError.value
}

function writeExtra(next: StructureItem, creating: boolean) {
  const key = venueId.value
  const source = kind.value === 'department' ? extraDepartments : extraPositions
  const list = source.value[key] ?? []
  source.value = {
    ...source.value,
    [key]: creating ? [...list, next] : list.map((item) => (item.id === next.id ? next : item)),
  }
}

async function save() {
  if (!venueId.value || !validate()) return
  pending.value = true
  formError.value = ''
  const text = description.value.trim()
  const venue = currentVenue.value
  const local = Boolean(venue?.example) || Boolean(selected.value && (selected.value.id.startsWith('copy-') || selected.value.id.startsWith('example-')))
  if (local && venue) {
    const next = structureItem(
      selected.value?.id ?? `${kind.value === 'department' ? 'example-dept' : 'example-pos'}-${crypto.randomUUID()}`,
      name.value.trim(),
      venue,
      text || null,
    )
    writeExtra(next, !selected.value)
    selected.value = next
    editing.value = false
    fill(next)
    pending.value = false
    return
  }
  const body = selected.value
    ? { name: name.value.trim(), description: text }
    : { name: name.value.trim(), description: text || undefined }
  try {
    const next =
      kind.value === 'department'
        ? selected.value
          ? await updateDepartment(venueId.value, selected.value.id, body)
          : await createDepartment(venueId.value, body)
        : selected.value
          ? await updatePosition(venueId.value, selected.value.id, body)
          : await createPosition(venueId.value, body)
    selected.value = next
    editing.value = false
    fill(next)
    await loadStructure(venueId.value)
  } catch (error) {
    formError.value = organizationError(error, 'Не удалось сохранить запись.')
  } finally {
    pending.value = false
  }
}

async function remove() {
  if (!selected.value || !venueId.value || pending.value) return
  const local = isExampleVenue(venueId.value) || selected.value.id.startsWith('copy-') || selected.value.id.startsWith('example-')
  if (local) {
    const key = venueId.value
    const source = kind.value === 'department' ? extraDepartments : extraPositions
    source.value = {
      ...source.value,
      [key]: (source.value[key] ?? []).filter((item) => item.id !== selected.value?.id),
    }
    open.value = false
    return
  }
  pending.value = true
  formError.value = ''
  try {
    if (kind.value === 'department') await deleteDepartment(venueId.value, selected.value.id)
    else await deletePosition(venueId.value, selected.value.id)
    open.value = false
    await loadStructure(venueId.value)
  } catch (error) {
    formError.value = organizationError(error, 'Не удалось удалить запись.')
  } finally {
    pending.value = false
  }
}

function openCopy() {
  const ids = pageVenues.value.map((venue) => venue.id)
  copyFrom.value = venueId.value || ids[0] || ''
  copyTo.value = ids.find((id) => id !== copyFrom.value) ?? ''
  copyError.value = ''
  copyNotice.value = ''
  copyOpen.value = true
}

async function structureOf(id: string) {
  const venue = pageVenues.value.find((item) => item.id === id)
  if (!venue || venue.example) {
    return {
      departments: extraDepartments.value[id] ?? [],
      positions: extraPositions.value[id] ?? [],
    }
  }
  const [departmentList, positionList] = await Promise.all([listDepartments(id), listPositions(id)])
  return {
    departments: mergeStructure(departmentList, extraDepartments.value[id] ?? []),
    positions: mergeStructure(positionList, extraPositions.value[id] ?? []),
  }
}

async function copyCatalog() {
  if (copyFrom.value === copyTo.value || !copyFrom.value || !copyTo.value) {
    copyError.value = 'Выберите два разных заведения.'
    return
  }
  copyPending.value = true
  copyError.value = ''
  copyNotice.value = ''
  try {
    const target = pageVenues.value.find((venue) => venue.id === copyTo.value)
    if (!target) return
    const sourceRoles = rolesByVenue.value[copyFrom.value] ?? []
    const targetRoles = rolesByVenue.value[copyTo.value] ?? []
    const takenRoles = new Set(targetRoles.map((role) => role.name.toLowerCase()))
    const copiedRoles = sourceRoles
      .filter((role) => !role.isProtected && role.name !== PROTECTED_ROLE_NAME && !takenRoles.has(role.name.toLowerCase()))
      .map((role) =>
        asVenueRole(
          {
            id: `copy-role-${crypto.randomUUID()}`,
            name: role.name,
            description: role.description,
            isProtected: false,
            assignedUsersCount: 0,
            permissions: role.permissions.map((item) => ({ ...item })),
          },
          true,
          copyJson(role.preview),
        ),
      )
    const source = await structureOf(copyFrom.value)
    const targetStructure = await structureOf(copyTo.value)
    const takenDepartments = new Set(targetStructure.departments.map((item) => item.name.toLowerCase()))
    const takenPositions = new Set(targetStructure.positions.map((item) => item.name.toLowerCase()))
    const copiedDepartments = source.departments
      .filter((item) => !takenDepartments.has(item.name.toLowerCase()))
      .map((item) => structureItem(`copy-dept-${crypto.randomUUID()}`, item.name, target, item.description))
    const copiedPositions = source.positions
      .filter((item) => !takenPositions.has(item.name.toLowerCase()))
      .map((item) => structureItem(`copy-pos-${crypto.randomUUID()}`, item.name, target, item.description))
    rolesByVenue.value = {
      ...rolesByVenue.value,
      [target.id]: [...targetRoles, ...copiedRoles],
    }
    extraDepartments.value = {
      ...extraDepartments.value,
      [target.id]: [...(extraDepartments.value[target.id] ?? []), ...copiedDepartments],
    }
    extraPositions.value = {
      ...extraPositions.value,
      [target.id]: [...(extraPositions.value[target.id] ?? []), ...copiedPositions],
    }
    venueId.value = target.id
    copyNotice.value = 'Скопировали отделы, должности и роли. Сотрудников нужно назначить заново. В базу это не записано.'
  } catch (error) {
    copyError.value = organizationError(error, 'Не удалось прочитать заведение.')
  } finally {
    copyPending.value = false
  }
}

watch(venueId, (id) => {
  roleOpen.value = false
  roleEmployees.value = []
  if (id) {
    void loadStructure(id)
    void loadVenuePeople(id)
  }
})

loadRoles()
loadVenues()
</script>

<template>
  <section class="catalog">
    <header class="catalog__header">
      <div>
        <p class="catalog__kicker">{{ currentUser?.organizationName || 'Организация' }}</p>
        <h1>Роли и права</h1>
      </div>
      <div v-if="catalogReady" class="catalog__tools">
        <AppButton variant="white" type="button" @click="openCopy">Скопировать</AppButton>
        <AppButton v-if="rolesError || venueRoles.length" @click="openRoleCreate">
          <AppIcon :icon="Plus" size="sm" />
          Добавить роль
        </AppButton>
      </div>
    </header>

    <div v-if="!catalogReady" class="catalog__sheet">
      <p class="catalog__state">Загружаем роли…</p>
    </div>
    <div v-else class="roles-layout">
      <div class="venue-row">
        <button
          v-for="venue in pageVenues"
          :key="venue.id"
          type="button"
          class="venue-pill"
          :data-on="venueId === venue.id"
          @click="venueId = venue.id"
        >
          <strong>{{ venue.name }}</strong>
          <span>{{ peopleLabel(venueCounts[venue.id] ?? 0) }}</span>
        </button>
      </div>
      <p v-if="copyNotice && !copyOpen" class="venue-note">{{ copyNotice }}</p>
      <p v-if="rolesError" class="app-alert" :class="{ 'app-alert--warn': rolesError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="rolesError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ rolesError }}</span>
      </p>
      <div v-if="!rolesError && !venueRoles.length" class="venue-empty">
        <span class="empty__mark">
          <AppIcon :icon="Permissions" size="display" />
        </span>
        <p>В этом заведении ролей пока нет. Добавьте роль или скопируйте их из другого заведения.</p>
        <AppButton size="sm" @click="openRoleCreate">
          <AppIcon :icon="Plus" size="sm" />
          Добавить роль
        </AppButton>
      </div>
      <div v-else-if="venueRoles.length" class="catalog__sheet">
        <table>
          <thead>
            <tr>
              <th>Название</th>
              <th>Доступ</th>
              <th>Сотрудники</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="role in venueRoles" :key="role.id" class="catalog__row" @click="openRole(role)">
              <td>
                <strong>{{ role.name }}</strong>
                <span class="catalog__meta">{{ role.description || 'Без описания' }}</span>
              </td>
              <td>{{ accessLabel(role) }}</td>
              <td>{{ peopleLabel(role.assignedUsersCount) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <h2 class="split">Отделы и должности</h2>

    <div v-if="catalogReady && !loading && !loadError && !pageVenues.length" class="empty">
      <span class="empty__mark">
        <AppIcon :icon="EveryUser" size="display" />
      </span>
      <p>Отделы и должности относятся к заведению. Сначала добавьте заведение.</p>
      <AppButton @click="router.push({ name: 'organization' })">
        <AppIcon :icon="Plus" size="sm" />
        Добавить заведение
      </AppButton>
    </div>

    <div v-else class="catalog__sheet">
      <p v-if="loading" class="catalog__state">Загружаем заведения…</p>
      <p v-else-if="loadError && !venueId" class="app-alert" :class="{ 'app-alert--warn': loadError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="loadError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ loadError }}</span>
      </p>
      <template v-else>
        <p v-if="loadError" class="app-alert" :class="{ 'app-alert--warn': loadError === NETWORK_MESSAGE }" role="alert">
          <AppIcon :icon="loadError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
          <span>{{ loadError }}</span>
        </p>
        <p v-else-if="structureLoading" class="catalog__state">Загружаем отделы и должности…</p>
        <div v-else class="board">
          <section>
            <div class="board__head">
              <h2>Отделы</h2>
              <button v-if="shownDepartments.length" type="button" @click="openCreate('department')">Добавить</button>
            </div>
            <div v-if="!shownDepartments.length" class="empty empty--pane">
              <span class="empty__mark">
                <AppIcon :icon="EveryUser" size="display" />
              </span>
              <p>Отделов в этом заведении пока нет.</p>
              <AppButton size="sm" @click="openCreate('department')">
                <AppIcon :icon="Plus" size="sm" />
                Добавить
              </AppButton>
            </div>
            <table v-else>
              <tbody>
                <tr v-for="item in shownDepartments" :key="item.id" class="catalog__row" @click="openItem('department', item)">
                  <td>
                    <strong>{{ item.name }}</strong>
                    <span class="catalog__meta">{{ item.description || 'Без описания' }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
          <section>
            <div class="board__head">
              <h2>Должности</h2>
              <button v-if="shownPositions.length" type="button" @click="openCreate('position')">Добавить</button>
            </div>
            <div v-if="!shownPositions.length" class="empty empty--pane">
              <span class="empty__mark">
                <AppIcon :icon="IdCard" size="display" />
              </span>
              <p>Должностей в этом заведении пока нет.</p>
              <AppButton size="sm" @click="openCreate('position')">
                <AppIcon :icon="Plus" size="sm" />
                Добавить
              </AppButton>
            </div>
            <table v-else>
              <tbody>
                <tr v-for="item in shownPositions" :key="item.id" class="catalog__row" @click="openItem('position', item)">
                  <td>
                    <strong>{{ item.name }}</strong>
                    <span class="catalog__meta">{{ item.description || 'Без описания' }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>
      </template>
    </div>
    </div>

    <AppDrawer :open="roleOpen" wide :title="roleSelected ? 'Роль' : 'Новая роль'" @close="roleOpen = false">
      <template v-if="roleSelected && !roleLocked" #tools>
        <button type="button" class="entity-pen" :data-on="roleEditing" :aria-label="roleEditing ? 'Свернуть' : 'Редактировать'" @click="roleEditing = !roleEditing">
          <AppIcon :icon="Write" size="md" />
        </button>
      </template>
      <p v-if="roleError" class="app-alert" :class="{ 'app-alert--warn': roleError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="roleError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ roleError }}</span>
      </p>
      <div class="entity-fold" :data-open="roleEditing || !roleSelected">
        <div class="entity-fold__clip">
          <div class="entity-fold__panel">
            <article v-if="roleSelected" class="role-card">
              <span class="role-card__mark">
                <AppIcon :icon="Permissions" size="lg" />
              </span>
              <div class="role-card__body">
                <p>{{ roleLocked ? 'Системная роль' : 'Роль' }}</p>
                <h3>{{ roleSelected.name }}</h3>
                <small>{{ roleSelected.description || 'Описание не указано' }}</small>
              </div>
              <aside class="role-card__stat">
                <b>{{ roleSelected.assignedUsersCount }}</b>
                <span>{{ peopleWord(roleSelected.assignedUsersCount) }}</span>
                <em v-if="roleLocked">Изменить нельзя</em>
              </aside>
            </article>
          </div>
        </div>
        <div class="entity-fold__clip">
          <form class="entity-fields" novalidate @submit.prevent="saveRole">
            <AppTextField
              v-model="roleName"
              label="Название"
              name="roleName"
              required
              maxlength="100"
              placeholder="Оператор"
              :error="roleField"
              @blur="validateRole()"
            />
            <AppTextArea v-model="roleDescription" label="Описание" name="roleDescription" maxlength="2000" />
          </form>
        </div>
      </div>

      <div v-if="roleSelected" class="role-switch">
        <button type="button" :data-on="rolePane === 'rights'" @click="rolePane = 'rights'">
          <strong>Назначить права</strong>
          <small>Таблицы разделов</small>
        </button>
        <button type="button" :data-on="rolePane === 'people'" @click="rolePane = 'people'">
          <strong>Добавить сотрудников</strong>
          <small>Кто получит эту роль</small>
        </button>
      </div>

      <Transition name="pane" mode="out-in">
      <div v-if="!roleSelected || rolePane === 'rights'" key="rights" class="rights-stack">
        <section v-for="section in rightSections" :key="section.id" class="rights" :data-open="openRights === section.id ? 'true' : 'false'">
          <button type="button" class="rights__bar" :aria-expanded="openRights === section.id" @click="openRights = section.id">
            <span class="rights__name">{{ section.title }}</span>
            <span v-if="section.test" class="rights__test">Тест</span>
            <span class="rights__hint">{{ sectionSummary(section.id) }}</span>
            <span class="rights__chevron" :data-open="openRights === section.id ? 'true' : 'false'">
              <AppIcon :icon="Down" size="sm" />
            </span>
          </button>
          <div class="rights__clip" :data-open="openRights === section.id ? 'true' : 'false'">
          <div class="rights__sheet">
            <table>
              <thead>
                <tr>
                  <th>Действие</th>
                  <th v-for="scope in permissionScopes" :key="scope">{{ scopeLabel[scope] }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="action in permissionActions" :key="action">
                  <th>{{ actionLabel[action] }}</th>
                  <td v-for="scope in permissionScopes" :key="scope">
                    <button
                      type="button"
                      :disabled="roleLocked || rolePending"
                      :data-on="scopeIn(section.id, action) === scope"
                      :data-scope="scope"
                      :aria-label="`${actionLabel[action]}: ${scopeLabel[scope]}`"
                      @click="chooseScope(section.id, action, scope)"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          </div>
        </section>
      </div>
      <div v-else key="people">
        <RoleMembersMock
          v-if="roleSelected"
          :role-name="roleSelected.name"
          :locked="roleLocked"
          :people="staffPeople"
          :departments="staffDepartments"
          :positions="staffPositions"
        />
      </div>
      </Transition>

      <template #footer>
        <div class="entity-actions">
          <AppButton class="action-back" variant="white" type="button" :disabled="rolePending" @click="roleOpen = false">Закрыть</AppButton>
          <button v-if="roleSelected && !roleLocked" type="button" class="danger" :disabled="rolePending" @click="removeRole">
            Удалить роль
          </button>
          <AppButton v-if="!roleSelected || rolePane === 'rights'" type="button" :loading="rolePending" :disabled="rolePending || roleLocked || (Boolean(roleSelected) && !roleDirty)" @click="saveRole">
            {{ rolePending ? 'Сохраняем…' : roleSelected ? 'Сохранить' : 'Добавить' }}
          </AppButton>
        </div>
      </template>
    </AppDrawer>

    <AppDrawer :open="open" :title="drawerTitle" @close="open = false">
      <template v-if="selected" #tools>
        <button type="button" class="entity-pen" :data-on="editing" :aria-label="editing ? 'Свернуть' : 'Редактировать'" @click="editing = !editing">
          <AppIcon :icon="Write" size="md" />
        </button>
      </template>
      <p v-if="formError" class="app-alert" :class="{ 'app-alert--warn': formError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="formError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ formError }}</span>
      </p>
      <div class="entity-fold" :data-open="editing || !selected">
        <div class="entity-fold__clip">
          <div class="entity-fold__panel">
            <article v-if="selected" class="entity-card">
              <span>{{ kind === 'department' ? 'Отдел' : 'Должность' }}</span>
              <strong>{{ selected.name }}</strong>
              <small>{{ selected.description || 'Описание не указано' }}</small>
            </article>
          </div>
        </div>
        <div class="entity-fold__clip">
          <form class="entity-fields" novalidate @submit.prevent="save">
            <AppTextField
              v-model="name"
              :label="kind === 'department' ? 'Название отдела' : 'Название должности'"
              name="structureName"
              required
              maxlength="255"
              :error="fieldError"
              @blur="validate()"
            />
            <AppTextArea v-model="description" label="Описание" name="structureDescription" maxlength="2000" />
          </form>
        </div>
      </div>
      <div v-if="selected" class="status-row">
        <button type="button" class="danger" :disabled="pending" @click="remove">
          {{ kind === 'department' ? 'Удалить отдел' : 'Удалить должность' }}
        </button>
      </div>
      <template #footer>
        <div class="entity-actions">
          <AppButton class="action-back" variant="white" type="button" :disabled="pending" @click="open = false">Закрыть</AppButton>
          <AppButton type="button" :loading="pending" :disabled="pending || (!editing && Boolean(selected))" @click="save">
            {{ pending ? 'Сохраняем…' : selected ? 'Сохранить' : 'Добавить' }}
          </AppButton>
        </div>
      </template>
    </AppDrawer>

    <AppDrawer :open="copyOpen" title="Скопировать заведение" @close="copyOpen = false">
      <div class="copy-form">
        <p>После копирования перейдут только отделы, должности, роли и табличные значения прав. Сотрудников нужно назначить заново.</p>
        <AppSelect v-model="copyFrom" label="Откуда" name="copyFrom" :options="pageVenueOptions" />
        <AppSelect v-model="copyTo" label="Куда" name="copyTo" :options="pageVenueOptions" />
        <p v-if="copyError" class="app-alert" role="alert">
          <AppIcon :icon="Attention" size="sm" />
          <span>{{ copyError }}</span>
        </p>
        <p v-if="copyNotice" class="copy-note">{{ copyNotice }}</p>
      </div>
      <template #footer>
        <div class="entity-actions">
          <AppButton class="action-back" variant="white" type="button" :disabled="copyPending" @click="copyOpen = false">Закрыть</AppButton>
          <AppButton type="button" :loading="copyPending" :disabled="copyPending" @click="copyCatalog">Скопировать</AppButton>
        </div>
      </template>
    </AppDrawer>
  </section>
</template>

<style lang="scss" scoped>
.roles-layout {
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.venue-empty {
  display: grid;
  justify-items: center;
  gap: 16px;
  width: 100%;
  margin: 0;
  padding: 56px 32px;
  border: 1px solid var(--black-80);
  border-radius: var(--radius-xl);
  background: var(--white-100);
  text-align: center;

  p {
    max-width: 42ch;
    margin: 0;
    color: var(--black-60);
    font-size: 16px;
    line-height: 24px;
  }
}

.split {
  margin: 0;
  color: var(--white-100);
  font-family: var(--font-heading);
  font-size: 28px;
  font-weight: 600;
  letter-spacing: -0.03em;
}

.venue-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.venue-pill {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 12px 16px;
  border: 1px solid var(--black-80);
  border-radius: var(--radius-lg);
  background: transparent;
  color: var(--white-100);
  font: inherit;
  cursor: pointer;

  strong {
    font-family: var(--font-heading);
    font-size: 16px;
    font-weight: 600;
  }

  span {
    color: var(--white-60);
    font-family: var(--font-heading);
    font-size: 13px;
    font-weight: 600;
  }

  &[data-on='true'] {
    border-color: var(--white-100);
    background: var(--white-100);
    color: var(--black-100);

    span {
      color: var(--black-60);
    }
  }
}

.venue-note {
  margin: -8px 0 0;
  color: var(--white-60);
  font-size: 14px;
  line-height: 20px;
}

.role-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 20px;

  button {
    display: grid;
    gap: 4px;
    padding: 14px 16px;
    border: 1px solid var(--white-70);
    border-radius: var(--radius-lg);
    background: var(--white-100);
    text-align: left;
    cursor: pointer;

    strong {
      color: var(--black-100);
      font-family: var(--font-heading);
      font-size: 16px;
      font-weight: 600;
    }

    small {
      color: var(--black-60);
      font-size: 13px;
    }

    &[data-on='true'] {
      border-color: var(--violet);

      strong {
        color: var(--violet);
      }
    }
  }
}

.pane-enter-active,
.pane-leave-active {
  transition:
    opacity 0.35s cubic-bezier(0.4, 0, 0.2, 1),
    transform 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}

.pane-enter-from,
.pane-leave-to {
  opacity: 0;
  transform: translateY(10px);
}

.role-card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 16px;
  align-items: center;
  padding: 20px 24px;
  border: 1px solid var(--white-70);
  border-radius: var(--radius-xl);
  background: var(--white-100);
}

.role-card__mark {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border: 1px solid var(--white-70);
  border-radius: var(--radius-lg);
  background: var(--white-90);
  color: var(--black-90);
}

.role-card__body {
  min-width: 0;

  p {
    margin-bottom: 4px;
    color: var(--black-60);
    font-family: var(--font-heading);
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }

  h3 {
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 28px;
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.15;
  }

  small {
    display: block;
    margin-top: 6px;
    color: var(--black-70);
    font-size: 16px;
    line-height: 24px;
  }
}

.role-card__stat {
  display: grid;
  justify-items: end;
  gap: 2px;

  b {
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 28px;
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1;
  }

  span,
  em {
    color: var(--black-60);
    font-family: var(--font-heading);
    font-size: 13px;
    font-style: normal;
    font-weight: 600;
  }
}

.rights-stack {
  display: grid;
  gap: 12px;
  margin-top: 16px;
}

.rights {
  overflow: hidden;
  border: 1px solid var(--white-70);
  border-radius: var(--radius-xl);
  background: var(--white-100);
}

.rights__bar {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 16px 18px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;

  .rights[data-open='true'] & {
    border-bottom: 1px solid var(--white-80);
  }
}

.rights__name {
  color: var(--black-100);
  font-family: var(--font-heading);
  font-size: 18px;
  font-weight: 600;
}

.rights__test {
  padding: 2px 8px;
  border: 1px solid var(--white-60);
  border-radius: 999px;
  color: var(--black-60);
  font-family: var(--font-heading);
  font-size: 12px;
  font-weight: 600;
}

.rights__hint {
  margin-left: auto;
  color: var(--black-60);
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 600;
}

.rights__clip {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.45s cubic-bezier(0.4, 0, 0.2, 1);

  &[data-open='true'] {
    grid-template-rows: 1fr;
  }
}

.rights__chevron {
  display: grid;
  color: var(--black-60);
  transition: transform 0.35s cubic-bezier(0.4, 0, 0.2, 1);

  &[data-open='false'] {
    transform: rotate(-90deg);
  }
}

.rights__sheet {
  min-height: 0;
  overflow: hidden;
  background: var(--white-100);

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    border-bottom: 1px solid var(--white-90);
    text-align: center;
  }

  th {
    padding: 14px 12px;
    color: var(--black-60);
    font-family: var(--font-heading);
    font-size: 13px;
    font-weight: 600;
    line-height: 16px;
  }

  thead th:first-child,
  tbody th {
    padding-left: 18px;
    color: var(--black-100);
    text-align: left;
    white-space: nowrap;
  }

  thead th:first-child {
    color: var(--black-60);
  }

  tbody td {
    padding: 0;
  }

  tr:last-child th,
  tr:last-child td {
    border-bottom: 0;
  }

  button {
    display: grid;
    place-items: center;
    width: 100%;
    min-height: 48px;
    border: 0;
    background: transparent;

    &::before {
      content: '';
      width: 18px;
      height: 18px;
      border: 1px solid var(--white-60);
      border-radius: 50%;
      background: var(--white-100);
    }

    &:hover:not(:disabled)::before {
      border-color: var(--violet);
    }

    &[data-on='true']::before {
      border-color: var(--violet);
      background: var(--violet);
      box-shadow: inset 0 0 0 4px var(--white-100);
    }

    &[data-scope='none']:hover:not(:disabled)::before,
    &[data-scope='none'][data-on='true']::before {
      border-color: var(--red);
    }

    &[data-scope='none'][data-on='true']::before {
      background: var(--red);
    }

    &:disabled {
      cursor: not-allowed;
    }

    &:disabled:not([data-on='true'])::before {
      opacity: 0.45;
    }
  }
}

.catalog__tools {
  display: flex;
  gap: 12px;
  align-items: center;
}

.venue {
  max-width: 420px;
  padding: 20px 18px 8px;
}

.copy-form {
  display: grid;
  gap: 16px;

  > p:first-child {
    margin: 0;
    color: var(--black-70);
    font-size: 16px;
    line-height: 24px;
  }
}

.copy-note {
  margin: 8px 0 0;
  color: var(--black-60);
  font-size: 14px;
  line-height: 20px;
}

.board {
  display: grid;
  grid-template-columns: 1fr 1fr;
  align-items: stretch;

  > section {
    display: flex;
    flex-direction: column;
    min-width: 0;

    &:first-child {
      border-right: 1px solid var(--white-80);
    }
  }

  .empty--pane {
    width: auto;
    margin: 36px 24px 40px;
    padding: 0;
  }

  .empty--pane :deep(.app-button) {
    width: 148px;
  }
}

.board__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 18px;
  border-bottom: 1px solid var(--white-80);

  h2 {
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 18px;
    font-weight: 600;
  }

  button {
    border: 0;
    background: transparent;
    color: var(--violet);
    font-family: var(--font-heading);
    font-size: 14px;
    font-weight: 600;
  }
}

.status-row {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
}

.danger {
  border: 0;
  background: transparent;
  color: var(--red);
  font-family: var(--font-heading);
  font-size: 14px;
  font-weight: 600;

  &:disabled {
    opacity: 0.45;
  }
}

@media (max-width: 800px) {
  .board {
    grid-template-columns: 1fr;
  }

  .board > section:first-child {
    border-right: 0;
    border-bottom: 1px solid var(--white-80);
  }
}
</style>
