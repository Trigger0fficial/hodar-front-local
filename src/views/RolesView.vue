<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Attention, CloseWifi, EveryUser, IdCard, Permissions, Plus, Write } from '@icon-park/vue-next'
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
  listVenues,
  organizationError,
  permissionActions,
  permissionResources,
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
import AppButton from '@/components/ui/AppButton.vue'
import AppDrawer from '@/components/ui/AppDrawer.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextArea from '@/components/ui/AppTextArea.vue'
import AppTextField from '@/components/ui/AppTextField.vue'
import { currentUser } from '@/session'

const router = useRouter()

const resourceLabel: Record<PermissionResource, string> = {
  violations: 'Нарушения',
}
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
const roleSelected = ref<OrgRole | null>(null)
const roleEditing = ref(false)
const rolePending = ref(false)
const roleError = ref('')
const roleField = ref('')
const roleName = ref('')
const roleDescription = ref('')
const matrix = ref<RolePermission[]>(emptyPermissions())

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
const venueId = ref('')
const departments = ref<StructureItem[]>([])
const positions = ref<StructureItem[]>([])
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

const venueOptions = computed(() =>
  venues.value.map((venue) => ({
    value: venue.id,
    label: venue.isActive ? venue.name : `${venue.name} · выключено`,
  })),
)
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

function peopleLabel(count: number) {
  const mod10 = count % 10
  const mod100 = count % 100
  const word =
    mod10 === 1 && mod100 !== 11 ? 'сотрудник' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'сотрудника' : 'сотрудников'
  return `${count} ${word}`
}

function fillRole(role: OrgRole) {
  roleName.value = role.name
  roleDescription.value = role.description ?? ''
  matrix.value = matrixFrom(role.permissions)
  roleField.value = ''
  roleError.value = ''
}

function openRoleCreate() {
  roleSelected.value = null
  roleEditing.value = true
  roleName.value = ''
  roleDescription.value = ''
  matrix.value = emptyPermissions()
  roleField.value = ''
  roleError.value = ''
  roleOpen.value = true
}

function openRole(role: OrgRole) {
  roleSelected.value = role
  roleEditing.value = false
  fillRole(role)
  roleOpen.value = true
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
  try {
    let current = roleSelected.value
    if (!current) {
      current = await createRole({
        name: nextName,
        description: nextDescription || undefined,
      })
      roleSelected.value = current
      current = await updateRolePermissions(current.id, matrix.value)
    } else {
      const nameChanged = nextName !== current.name
      const descriptionChanged = nextDescription !== (current.description ?? '')
      if (nameChanged || descriptionChanged) {
        current = await updateRole(current.id, {
          ...(nameChanged ? { name: nextName } : {}),
          ...(descriptionChanged ? { description: nextDescription } : {}),
        })
      }
      if (!sameMatrix(current.permissions, matrix.value)) {
        current = await updateRolePermissions(current.id, matrix.value)
      }
    }
    roleSelected.value = current
    roleEditing.value = false
    fillRole(current)
    await loadRoles()
  } catch (error) {
    roleError.value = organizationError(error, 'Не удалось сохранить роль.')
  } finally {
    rolePending.value = false
  }
}

async function removeRole() {
  if (!roleSelected.value || rolePending.value) return
  rolePending.value = true
  roleError.value = ''
  try {
    await deleteRole(roleSelected.value.id)
    roleOpen.value = false
    await loadRoles()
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
    if (!venues.value.some((venue) => venue.id === venueId.value)) {
      venueId.value = venues.value[0]?.id ?? ''
    }
  } catch (error) {
    loadError.value = organizationError(error, 'Не удалось загрузить заведения.')
  } finally {
    loading.value = false
  }
}

async function loadStructure(id: string) {
  if (!id) {
    departments.value = []
    positions.value = []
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

async function save() {
  if (!venueId.value || !validate()) return
  pending.value = true
  formError.value = ''
  const text = description.value.trim()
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

watch(venueId, (id) => {
  if (id) void loadStructure(id)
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
      <AppButton v-if="rolesLoading || rolesError || roles.length" @click="openRoleCreate">
        <AppIcon :icon="Plus" size="sm" />
        Добавить роль
      </AppButton>
    </header>

    <div v-if="!rolesLoading && !rolesError && !roles.length" class="empty">
      <span class="empty__mark">
        <AppIcon :icon="Permissions" size="display" />
      </span>
      <p>Ролей пока нет. Добавьте роль и отметьте, что ей можно делать с нарушениями.</p>
      <AppButton @click="openRoleCreate">
        <AppIcon :icon="Plus" size="sm" />
        Добавить роль
      </AppButton>
    </div>

    <div v-else class="catalog__sheet">
      <p v-if="rolesLoading" class="catalog__state">Загружаем роли…</p>
      <p v-else-if="rolesError" class="app-alert" :class="{ 'app-alert--warn': rolesError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="rolesError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ rolesError }}</span>
      </p>
      <table v-else>
        <thead>
          <tr>
            <th>Название</th>
            <th>Доступ</th>
            <th>Сотрудники</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="role in roles" :key="role.id" class="catalog__row" @click="openRole(role)">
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

    <div v-if="!loading && !loadError && !venues.length" class="empty">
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
        <div class="venue">
          <AppSelect v-model="venueId" label="Заведение" name="structureVenue" :options="venueOptions" />
        </div>
        <p v-if="loadError" class="app-alert" :class="{ 'app-alert--warn': loadError === NETWORK_MESSAGE }" role="alert">
          <AppIcon :icon="loadError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
          <span>{{ loadError }}</span>
        </p>
        <p v-else-if="structureLoading" class="catalog__state">Загружаем отделы и должности…</p>
        <div v-else class="board">
          <section>
            <div class="board__head">
              <h2>Отделы</h2>
              <button v-if="departments.length" type="button" @click="openCreate('department')">Добавить</button>
            </div>
            <div v-if="!departments.length" class="empty empty--pane">
              <span class="empty__mark">
                <AppIcon :icon="EveryUser" size="display" />
              </span>
              <p>Отделов в этом заведении пока нет.</p>
              <AppButton @click="openCreate('department')">
                <AppIcon :icon="Plus" size="sm" />
                Добавить отдел
              </AppButton>
            </div>
            <table v-else>
              <tbody>
                <tr v-for="item in departments" :key="item.id" class="catalog__row" @click="openItem('department', item)">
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
              <button v-if="positions.length" type="button" @click="openCreate('position')">Добавить</button>
            </div>
            <div v-if="!positions.length" class="empty empty--pane">
              <span class="empty__mark">
                <AppIcon :icon="IdCard" size="display" />
              </span>
              <p>Должностей в этом заведении пока нет.</p>
              <AppButton @click="openCreate('position')">
                <AppIcon :icon="Plus" size="sm" />
                Добавить должность
              </AppButton>
            </div>
            <table v-else>
              <tbody>
                <tr v-for="item in positions" :key="item.id" class="catalog__row" @click="openItem('position', item)">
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

    <AppDrawer :open="roleOpen" :title="roleSelected ? 'Роль' : 'Новая роль'" @close="roleOpen = false">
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
            <article v-if="roleSelected" class="entity-card">
              <span>{{ roleLocked ? 'Системная роль' : 'Роль' }}</span>
              <strong>{{ roleSelected.name }}</strong>
              <small>{{ roleSelected.description || 'Описание не указано' }}</small>
              <em>{{ peopleLabel(roleSelected.assignedUsersCount) }}</em>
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

      <div class="matrix">
        <section v-for="resource in permissionResources" :key="resource">
          <h3>{{ resourceLabel[resource] }}</h3>
          <p v-if="roleLocked" class="entity-note">Системную роль нельзя изменить. У руководителя доступ ко всем нарушениям организации.</p>
          <p v-else class="entity-note">«Нельзя» закрывает действие. Остальные варианты задают, чьи нарушения доступны роли.</p>
          <div v-for="action in permissionActions" :key="action" class="matrix__row">
            <p>{{ actionLabel[action] }}</p>
            <div>
              <button
                v-for="scope in permissionScopes"
                :key="scope"
                type="button"
                :disabled="roleLocked || rolePending"
                :data-on="scopeOf(resource, action) === scope"
                :data-scope="scope"
                @click="setScope(resource, action, scope)"
              >
                {{ scopeLabel[scope] }}
              </button>
            </div>
          </div>
        </section>
      </div>

      <div v-if="roleSelected" class="status-row">
        <button type="button" class="danger" :disabled="rolePending" @click="removeRole">Удалить роль</button>
      </div>

      <template #footer>
        <div class="entity-actions">
          <AppButton variant="white" type="button" :disabled="rolePending" @click="roleOpen = false">Закрыть</AppButton>
          <AppButton type="button" :loading="rolePending" :disabled="rolePending || roleLocked || (Boolean(roleSelected) && !roleDirty)" @click="saveRole">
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
          <AppButton variant="white" type="button" :disabled="pending" @click="open = false">Закрыть</AppButton>
          <AppButton type="button" :loading="pending" :disabled="pending || (!editing && Boolean(selected))" @click="save">
            {{ pending ? 'Сохраняем…' : selected ? 'Сохранить' : 'Добавить' }}
          </AppButton>
        </div>
      </template>
    </AppDrawer>
  </section>
</template>

<style lang="scss" scoped>
.split {
  margin: 40px 0 16px;
  color: var(--white-100);
  font-family: var(--font-heading);
  font-size: 28px;
  font-weight: 600;
  letter-spacing: -0.03em;
}

.matrix {
  display: grid;
  gap: 20px;
  margin-top: 24px;

  h3 {
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 18px;
    font-weight: 600;
  }

  .entity-note {
    margin-top: 8px;
  }
}

.matrix__row {
  display: grid;
  gap: 8px;
  margin-top: 16px;

  > p {
    color: var(--black-80);
    font-family: var(--font-heading);
    font-size: 13px;
    font-weight: 600;
  }

  div {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  button {
    padding: 8px 12px;
    border: 1px solid var(--white-70);
    border-radius: 999px;
    background: var(--white-100);
    color: var(--black-90);
    font-family: var(--font-heading);
    font-size: 13px;
    font-weight: 600;

    &[data-on='true'] {
      border-color: var(--violet);
      color: var(--violet);
    }

    &[data-scope='none'][data-on='true'] {
      border-color: var(--red);
      color: var(--red);
    }

    &:disabled {
      cursor: not-allowed;
      opacity: 0.72;
    }
  }
}

.venue {
  max-width: 420px;
  padding: 20px 18px 8px;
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
