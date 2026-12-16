<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Attention, CloseWifi, Peoples, Plus, Write } from '@icon-park/vue-next'
import {
  activateEmployee,
  countEmployees,
  createDepartment,
  createEmployee,
  createPosition,
  deactivateEmployee,
  deleteEmployee,
  listDepartments,
  listEmployees,
  listPositions,
  listRoles,
  listVenues,
  organizationError,
  tariffLimits,
  resendEmployeeInvitation,
  updateEmployee,
  type Employee,
  type OrgRole,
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

const employees = ref<Employee[]>([])
const maxEmployees = ref<number | null>(null)
const venueCounts = ref<Record<string, number>>({})
const page = ref(1)
const hasNext = ref(false)
const venues = ref<Venue[]>([])
const roles = ref<OrgRole[]>([])
const departments = ref<StructureItem[]>([])
const positions = ref<StructureItem[]>([])
const loading = ref(true)
const loadError = ref('')
const open = ref(false)
const selected = ref<Employee | null>(null)
const editing = ref(false)
const pending = ref(false)
const formError = ref('')
const notice = ref('')
const fieldErrors = reactive<Record<string, string>>({})
const form = reactive({
  email: '',
  fullName: '',
  venueId: '',
  departmentId: '',
  positionId: '',
  roleIds: [] as string[],
})
const adder = ref<'' | 'department' | 'position'>('')
const adderName = ref('')
const adderDescription = ref('')
const adderError = ref('')
const adderPending = ref(false)

const assignableRoles = computed(() => roles.value.filter((role) => !role.isProtected))
const activeVenues = computed(() => venues.value.filter((venue) => venue.isActive))
const venueOptions = computed(() => activeVenues.value.map((venue) => ({ value: venue.id, label: venue.name })))
const departmentOptions = computed(() => departments.value.map((item) => ({ value: item.id, label: item.name })))
const positionOptions = computed(() => positions.value.map((item) => ({ value: item.id, label: item.name })))
const locked = computed(() => Boolean(selected.value?.roles.some((role) => role.isProtected)))
const employeeBlocked = computed(() => {
  const cap = maxEmployees.value
  if (cap === null) return false
  const active = venues.value.filter((venue) => venue.isActive)
  if (!active.length) return false
  return active.every((venue) => (venueCounts.value[venue.id] ?? 0) >= cap)
})

function quotaLabel(count: number, one: string, few: string, many: string) {
  const mod10 = count % 10
  const mod100 = count % 100
  const word = mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
  return `${count} ${word}`
}

const employeeLimitText = computed(() =>
  maxEmployees.value === null
    ? ''
    : `В рамках тарифа в одном заведении можно добавить только ${quotaLabel(maxEmployees.value, 'сотрудника', 'сотрудника', 'сотрудников')}. Во всех заведениях этот лимит уже исчерпан.`,
)

function clearErrors() {
  formError.value = ''
  notice.value = ''
  Object.keys(fieldErrors).forEach((key) => delete fieldErrors[key])
}

function closeAdder() {
  adder.value = ''
  adderName.value = ''
  adderDescription.value = ''
  adderError.value = ''
}

function resetForm() {
  form.email = ''
  form.fullName = ''
  form.venueId = ''
  form.departmentId = ''
  form.positionId = ''
  form.roleIds = []
  departments.value = []
  positions.value = []
  closeAdder()
  clearErrors()
}

async function loadStructure(venueId: string) {
  if (!venueId) {
    departments.value = []
    positions.value = []
    return
  }
  const [departmentList, positionList] = await Promise.all([listDepartments(venueId), listPositions(venueId)])
  departments.value = departmentList
  positions.value = positionList
}

async function fill(employee: Employee) {
  form.email = employee.email
  form.fullName = employee.fullName
  form.venueId = employee.venue.id
  form.roleIds = employee.roles.filter((role) => !role.isProtected).map((role) => role.id)
  await loadStructure(employee.venue.id)
  form.departmentId = employee.department.id
  form.positionId = employee.position.id
}

async function load(nextPage = 1, append = false) {
  loading.value = !append
  loadError.value = ''
  try {
    const [employeePage, venueList, roleList] = await Promise.all([
      listEmployees(nextPage),
      append ? Promise.resolve(venues.value) : listVenues(),
      append ? Promise.resolve(roles.value) : listRoles(),
    ])
    employees.value = append ? [...employees.value, ...employeePage.items] : employeePage.items
    page.value = employeePage.page
    hasNext.value = employeePage.hasNextPage
    if (!append) {
      venues.value = venueList
      roles.value = roleList
      const limits = await tariffLimits()
      maxEmployees.value = limits.maxEmployeesPerVenue
      const active = venueList.filter((venue) => venue.isActive)
      const counts = await Promise.all(
        active.map(async (venue) => {
          try {
            return [venue.id, await countEmployees(venue.id)] as const
          } catch {
            return [venue.id, 0] as const
          }
        }),
      )
      venueCounts.value = Object.fromEntries(counts)
    }
  } catch (error) {
    loadError.value = organizationError(error, 'Не удалось загрузить сотрудников.')
  } finally {
    loading.value = false
  }
}

function openCreate() {
  selected.value = null
  editing.value = true
  resetForm()
  open.value = true
}

async function openEmployee(employee: Employee) {
  selected.value = employee
  editing.value = false
  closeAdder()
  clearErrors()
  open.value = true
  try {
    await fill(employee)
  } catch (error) {
    formError.value = organizationError(error, 'Не удалось открыть карточку сотрудника.')
  }
}

function beginAdd(next: 'department' | 'position') {
  if (!form.venueId || adderPending.value) return
  adder.value = adder.value === next ? '' : next
  adderName.value = ''
  adderDescription.value = ''
  adderError.value = ''
}

function validateAdder() {
  const text = adderName.value.trim()
  adderError.value = !text
    ? adder.value === 'department'
      ? 'Укажите название отдела.'
      : 'Укажите название должности.'
    : text.length > 255
      ? 'Название не длиннее 255 символов.'
      : adderDescription.value.trim().length > 2000
        ? 'Описание не длиннее 2000 символов.'
        : ''
  return !adderError.value
}

async function saveAdd() {
  if (!form.venueId || !adder.value || !validateAdder()) return
  adderPending.value = true
  formError.value = ''
  const body = {
    name: adderName.value.trim(),
    description: adderDescription.value.trim() || undefined,
  }
  try {
    if (adder.value === 'department') {
      const created = await createDepartment(form.venueId, body)
      await loadStructure(form.venueId)
      form.departmentId = created.id
      fieldErrors.departmentId = ''
    } else {
      const created = await createPosition(form.venueId, body)
      await loadStructure(form.venueId)
      form.positionId = created.id
      fieldErrors.positionId = ''
    }
    closeAdder()
  } catch (error) {
    formError.value = organizationError(error, 'Не удалось сохранить запись.')
  } finally {
    adderPending.value = false
  }
}

async function onVenue(venueId: string) {
  form.venueId = venueId
  form.departmentId = ''
  form.positionId = ''
  closeAdder()
  try {
    await loadStructure(venueId)
  } catch (error) {
    formError.value = organizationError(error, 'Не удалось загрузить отделы и должности.')
  }
}

function toggleRole(id: string) {
  form.roleIds = form.roleIds.includes(id) ? form.roleIds.filter((item) => item !== id) : [...form.roleIds, id]
  fieldErrors.roleIds = ''
}

function emailError(value: string) {
  const text = value.trim()
  if (!text) return 'Укажите почту сотрудника.'
  if (text.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text)) return 'Укажите почту в виде name@company.ru.'
  return ''
}

function validate() {
  fieldErrors.email = selected.value ? '' : emailError(form.email)
  const name = form.fullName.trim()
  fieldErrors.fullName = !name ? 'Укажите ФИО сотрудника.' : name.length > 255 ? 'ФИО не длиннее 255 символов.' : ''
  fieldErrors.venueId = form.venueId ? '' : 'Выберите заведение.'
  fieldErrors.departmentId = form.departmentId ? '' : 'Выберите отдел.'
  fieldErrors.positionId = form.positionId ? '' : 'Выберите должность.'
  fieldErrors.roleIds = form.roleIds.length ? '' : 'Назначьте хотя бы одну роль.'
  return Object.values(fieldErrors).every((value) => !value)
}

async function save() {
  formError.value = ''
  notice.value = ''
  if (locked.value) {
    formError.value = 'Руководителя нельзя изменить как сотрудника.'
    return
  }
  if (!validate()) return
  pending.value = true
  try {
    if (!selected.value) {
      await createEmployee({
        email: form.email.trim(),
        fullName: form.fullName.trim(),
        venueId: form.venueId,
        departmentId: form.departmentId,
        positionId: form.positionId,
        roleIds: form.roleIds,
      })
      open.value = false
    } else {
      const next = await updateEmployee(selected.value.id, {
        fullName: form.fullName.trim(),
        venueId: form.venueId,
        departmentId: form.departmentId,
        positionId: form.positionId,
        roleIds: form.roleIds,
      })
      selected.value = next
      await fill(next)
      editing.value = false
    }
    await load()
  } catch (error) {
    formError.value = organizationError(error, 'Не удалось сохранить сотрудника.')
  } finally {
    pending.value = false
  }
}

async function run(action: 'activate' | 'deactivate' | 'invite' | 'delete') {
  if (!selected.value || pending.value || locked.value) return
  pending.value = true
  formError.value = ''
  notice.value = ''
  try {
    if (action === 'delete') {
      await deleteEmployee(selected.value.id)
      open.value = false
      await load()
      return
    }
    if (action === 'invite') {
      await resendEmployeeInvitation(selected.value.id)
      notice.value = 'Приглашение отправлено.'
      return
    }
    const next = action === 'activate' ? await activateEmployee(selected.value.id) : await deactivateEmployee(selected.value.id)
    selected.value = next
    await fill(next)
    await load()
  } catch (error) {
    formError.value = organizationError(
      error,
      action === 'delete' ? 'Не удалось удалить сотрудника.' : 'Не удалось изменить сотрудника.',
    )
  } finally {
    pending.value = false
  }
}

load()
</script>

<template>
  <section class="catalog">
    <header class="catalog__header">
      <div>
        <p class="catalog__kicker">Организация</p>
        <h1>Сотрудники</h1>
      </div>
      <span v-if="loading || loadError || employees.length" class="limit">
        <AppButton :disabled="employeeBlocked" @click="openCreate">
          <AppIcon :icon="Plus" size="sm" />
          Добавить сотрудника
        </AppButton>
        <span v-if="employeeBlocked" class="limit__tip" role="tooltip">{{ employeeLimitText }}</span>
      </span>
    </header>

    <div v-if="!loading && !loadError && !employees.length" class="empty">
      <span class="empty__mark">
        <AppIcon :icon="Peoples" size="display" />
      </span>
      <p>Сотрудников пока нет. Добавьте первого и отправьте ему приглашение.</p>
      <span class="limit limit--center">
        <AppButton :disabled="employeeBlocked" @click="openCreate">
          <AppIcon :icon="Plus" size="sm" />
          Добавить сотрудника
        </AppButton>
        <span v-if="employeeBlocked" class="limit__tip" role="tooltip">{{ employeeLimitText }}</span>
      </span>
    </div>

    <div v-else class="catalog__sheet">
      <p v-if="loading" class="catalog__state">Загружаем сотрудников…</p>
      <p v-else-if="loadError" class="app-alert" :class="{ 'app-alert--warn': loadError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="loadError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ loadError }}</span>
      </p>
      <table v-else>
        <thead>
          <tr>
            <th>Имя</th>
            <th>Заведение</th>
            <th>Отдел</th>
            <th>Должность</th>
            <th>Статус</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="employee in employees" :key="employee.id" class="catalog__row" @click="openEmployee(employee)">
            <td>
              <strong>{{ employee.fullName }}</strong>
              <span class="catalog__meta">{{ employee.email }}</span>
            </td>
            <td>{{ employee.venue.name }}</td>
            <td>{{ employee.department.name }}</td>
            <td>{{ employee.position.name }}</td>
            <td>
              <span class="catalog__status" :data-on="employee.isActive">
                {{ employee.isActive ? 'Активен' : 'Ждёт активации' }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="hasNext" class="more">
        <AppButton variant="white" type="button" @click="load(page + 1, true)">Показать ещё</AppButton>
      </div>
    </div>

    <AppDrawer :open="open" :title="selected ? 'Сотрудник' : 'Новый сотрудник'" @close="open = false">
      <template v-if="selected && !locked" #tools>
        <button type="button" class="entity-pen" :data-on="editing" :aria-label="editing ? 'Свернуть' : 'Редактировать'" @click="editing = !editing">
          <AppIcon :icon="Write" size="md" />
        </button>
      </template>
      <p v-if="formError" class="app-alert" :class="{ 'app-alert--warn': formError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="formError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ formError }}</span>
      </p>
      <p v-if="notice" class="ok">{{ notice }}</p>
      <p v-if="locked" class="entity-note">Это руководитель организации. Его карточку отсюда не меняют.</p>
      <div class="entity-fold" :data-open="(editing || !selected) && !locked">
        <div class="entity-fold__clip">
          <div class="entity-fold__panel">
            <article v-if="selected" class="entity-card">
              <span>{{ selected.email }}</span>
              <strong>{{ selected.fullName }}</strong>
              <small>{{ selected.venue.name }} · {{ selected.department.name }} · {{ selected.position.name }}</small>
              <small>{{ selected.roles.map((role) => role.name).join(', ') || 'Роль не назначена' }}</small>
              <em :data-on="selected.isActive">{{ selected.isActive ? 'Активен' : 'Ждёт активации' }}</em>
              <small>Нарушения: {{ selected.violationsCount }}</small>
            </article>
          </div>
        </div>
        <div class="entity-fold__clip">
          <form class="entity-fields" novalidate @submit.prevent="save">
            <AppTextField
              v-if="!selected"
              v-model="form.email"
              label="Почта"
              name="email"
              type="email"
              required
              maxlength="255"
              placeholder="name@company.ru"
              :error="fieldErrors.email"
              @blur="validate()"
            />
            <p v-else class="entity-note">Почта {{ selected.email }} не меняется.</p>
            <AppTextField
              v-model="form.fullName"
              label="ФИО"
              name="fullName"
              required
              maxlength="255"
              placeholder="Иванов Иван Иванович"
              :error="fieldErrors.fullName"
              @blur="validate()"
            />
            <AppSelect
              :model-value="form.venueId"
              label="Заведение"
              name="venueId"
              placeholder="Выберите заведение"
              :options="venueOptions"
              :error="fieldErrors.venueId"
              @update:model-value="onVenue"
              @blur="validate()"
            />
            <p v-if="!activeVenues.length" class="entity-note">Сначала добавьте активное заведение в разделе «Организация».</p>
            <AppSelect
              v-model="form.departmentId"
              label="Отдел"
              name="departmentId"
              placeholder="Выберите отдел"
              :options="departmentOptions"
              :error="fieldErrors.departmentId"
              @blur="validate()"
            />
            <p v-if="form.venueId && !departments.length && adder !== 'department'" class="entity-note">В этом заведении нет отделов.</p>
            <button v-if="form.venueId" type="button" class="inline-add" :disabled="adderPending" @click="beginAdd('department')">
              {{ adder === 'department' ? 'Свернуть' : 'Новый отдел' }}
            </button>
            <div v-if="adder === 'department'" class="inline-form">
              <AppTextField
                v-model="adderName"
                label="Название отдела"
                name="newDepartment"
                required
                maxlength="255"
                :error="adderError"
                @blur="validateAdder()"
              />
              <AppTextArea v-model="adderDescription" label="Описание" name="newDepartmentDescription" maxlength="2000" />
              <AppButton type="button" :loading="adderPending" :disabled="adderPending" @click="saveAdd">Добавить отдел</AppButton>
            </div>
            <AppSelect
              v-model="form.positionId"
              label="Должность"
              name="positionId"
              placeholder="Выберите должность"
              :options="positionOptions"
              :error="fieldErrors.positionId"
              @blur="validate()"
            />
            <p v-if="form.venueId && !positions.length && adder !== 'position'" class="entity-note">В этом заведении нет должностей.</p>
            <button v-if="form.venueId" type="button" class="inline-add" :disabled="adderPending" @click="beginAdd('position')">
              {{ adder === 'position' ? 'Свернуть' : 'Новая должность' }}
            </button>
            <div v-if="adder === 'position'" class="inline-form">
              <AppTextField
                v-model="adderName"
                label="Название должности"
                name="newPosition"
                required
                maxlength="255"
                :error="adderError"
                @blur="validateAdder()"
              />
              <AppTextArea v-model="adderDescription" label="Описание" name="newPositionDescription" maxlength="2000" />
              <AppButton type="button" :loading="adderPending" :disabled="adderPending" @click="saveAdd">Добавить должность</AppButton>
            </div>
            <div class="roles">
              <p>Роли</p>
              <div>
                <button
                  v-for="role in assignableRoles"
                  :key="role.id"
                  type="button"
                  :data-on="form.roleIds.includes(role.id)"
                  @click="toggleRole(role.id)"
                >
                  {{ role.name }}
                </button>
              </div>
              <small v-if="fieldErrors.roleIds">{{ fieldErrors.roleIds }}</small>
              <p v-if="!assignableRoles.length" class="entity-note">Ролей для назначения нет.</p>
            </div>
          </form>
        </div>
      </div>

      <div v-if="selected && !locked" class="moves">
        <AppButton v-if="!selected.isActive" variant="white" type="button" :disabled="pending" @click="run('invite')">
          Отправить приглашение
        </AppButton>
        <AppButton variant="white" type="button" :disabled="pending" @click="run(selected.isActive ? 'deactivate' : 'activate')">
          {{ selected.isActive ? 'Выключить' : 'Активировать' }}
        </AppButton>
        <button type="button" class="danger" :disabled="pending" @click="run('delete')">Удалить сотрудника</button>
      </div>

      <template #footer>
        <div class="entity-actions">
          <AppButton class="action-back" variant="white" type="button" :disabled="pending" @click="open = false">Закрыть</AppButton>
          <AppButton type="button" :loading="pending" :disabled="pending || locked || (!editing && Boolean(selected))" @click="save">
            {{ pending ? 'Сохраняем…' : selected ? 'Сохранить' : 'Создать' }}
          </AppButton>
        </div>
      </template>
    </AppDrawer>
  </section>
</template>

<style lang="scss" scoped>
.ok {
  margin-bottom: 12px;
  color: var(--green);
  font-size: 14px;
}

.more {
  padding: 16px 18px 20px;
}

.roles {
  display: grid;
  gap: 8px;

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
  }

  small {
    color: var(--red);
    font-size: 13px;
  }
}

.inline-add {
  justify-self: start;
  border: 0;
  background: transparent;
  color: var(--violet);
  font-family: var(--font-heading);
  font-size: 14px;
  font-weight: 600;

  &:disabled {
    opacity: 0.45;
  }
}

.inline-form {
  display: grid;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--white-70);
  border-radius: var(--radius-lg);
  background: var(--white-90);
}

.moves {
  display: grid;
  gap: 12px;
  margin-top: 20px;
}

.danger {
  justify-self: start;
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
</style>
