<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Attention, BuildingOne, Down, IdCard, Peoples, Plus } from '@icon-park/vue-next'
import AppDetailState from '@/components/ui/AppDetailState.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppModal from '@/components/ui/AppModal.vue'
import { PROTECTED_ROLE_NAME, mockEmployees, type StaffGroup, type StaffPerson } from '@/mocks/role-members'

const props = defineProps<{
  roleName: string
  locked: boolean
  people: StaffPerson[]
  departments: StaffGroup[]
  positions: StaffGroup[]
}>()

const mode = ref<'employees' | 'department' | 'position'>('employees')
const pickedIds = ref<string[]>([])
const departmentNames = ref<string[]>([])
const positionNames = ref<string[]>([])
const openGroup = ref('')
const notice = ref('')
const pickerError = ref('')
const addOpen = ref(false)
const confirmOpen = ref(false)

const roleOverride = ref<Record<string, string | null>>({})
const onlyMock = computed(() => props.people.every((person) => person.mock))

function shownRoles(person: StaffPerson) {
  if (Object.prototype.hasOwnProperty.call(roleOverride.value, person.id)) {
    const name = roleOverride.value[person.id]
    return name ? [name] : []
  }
  return person.roleNames
}

const members = computed(() => props.people.filter((person) => shownRoles(person).includes(props.roleName)))

const targets = computed(() => {
  if (mode.value === 'employees') {
    return props.people.filter((person) => pickedIds.value.includes(person.id))
  }
  if (mode.value === 'department') {
    return props.people.filter((person) => departmentNames.value.includes(person.departmentName))
  }
  return props.people.filter((person) => positionNames.value.includes(person.positionName))
})

function isBlocked(person: StaffPerson) {
  return props.roleName !== PROTECTED_ROLE_NAME && shownRoles(person).includes(PROTECTED_ROLE_NAME)
}

function isAlready(person: StaffPerson) {
  const roles = shownRoles(person)
  return roles.includes(props.roleName) && roles.every((name) => name === props.roleName)
}

const clean = computed(() => targets.value.filter((person) => !shownRoles(person).length))
const blocked = computed(() => targets.value.filter((person) => isBlocked(person)))
const already = computed(() => targets.value.filter((person) => isAlready(person)))
const conflicts = computed(() =>
  targets.value.filter((person) => !isBlocked(person) && !isAlready(person) && shownRoles(person).some((name) => name !== props.roleName)),
)
const dropped = computed(() => {
  if (mode.value !== 'employees') return []
  const kept = new Set(pickedIds.value)
  return members.value.filter((person) => !kept.has(person.id))
})

watch(
  () => props.roleName,
  () => {
    addOpen.value = false
    confirmOpen.value = false
    notice.value = ''
    pickerError.value = ''
    pickedIds.value = []
    departmentNames.value = []
    positionNames.value = []
    openGroup.value = ''
  },
)

function openPicker() {
  mode.value = 'employees'
  pickedIds.value = members.value.map((person) => person.id)
  departmentNames.value = []
  positionNames.value = []
  openGroup.value = ''
  pickerError.value = ''
  addOpen.value = true
}

function setMode(next: 'employees' | 'department' | 'position') {
  mode.value = next
  openGroup.value = ''
}

function toggleGroup(key: string) {
  openGroup.value = openGroup.value === key ? '' : key
}

function peopleIn(key: 'departmentName' | 'positionName', name: string) {
  return props.people.filter((person) => person[key] === name)
}

function toggleName(list: string[], name: string) {
  return list.includes(name) ? list.filter((item) => item !== name) : [...list, name]
}

function togglePerson(id: string) {
  pickedIds.value = pickedIds.value.includes(id) ? pickedIds.value.filter((item) => item !== id) : [...pickedIds.value, id]
}

function roleCaption(person: StaffPerson) {
  const roles = shownRoles(person)
  return roles.length ? roles.join(', ') : 'Без роли'
}

function otherRole(person: StaffPerson) {
  return shownRoles(person).filter((name) => name !== props.roleName).join(', ')
}

function countLabel(count: number) {
  const mod10 = count % 10
  const mod100 = count % 100
  const word = mod10 === 1 && mod100 !== 11 ? 'сотрудник' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'сотрудника' : 'сотрудников'
  return `${count} ${word}`
}

function release(list: StaffPerson[]) {
  const ids = new Set(list.filter((person) => person.mock).map((person) => person.id))
  mockEmployees.value = mockEmployees.value.map((person) =>
    ids.has(person.id) && person.roleName === props.roleName ? { ...person, roleName: null } : person,
  )
  const next = { ...roleOverride.value }
  for (const person of list) {
    if (person.mock) continue
    const rest = shownRoles(person).filter((name) => name !== props.roleName)
    next[person.id] = rest[0] ?? null
  }
  roleOverride.value = next
}

function apply(moveConflicts: boolean) {
  const adding = clean.value
  const moving = moveConflicts ? conflicts.value : []
  const removing = dropped.value
  const blockedCount = blocked.value.length
  const chosen = [...adding, ...moving]
  release(removing)
  const mockIds = new Set(chosen.filter((person) => person.mock).map((person) => person.id))
  mockEmployees.value = mockEmployees.value.map((person) => (mockIds.has(person.id) ? { ...person, roleName: props.roleName } : person))
  const next = { ...roleOverride.value }
  for (const person of chosen) {
    if (!person.mock) next[person.id] = props.roleName
  }
  roleOverride.value = next
  const parts = [
    adding.length ? `Добавили ${adding.length}` : '',
    moving.length ? `перенесли ${moving.length}` : '',
    removing.length ? `сняли ${removing.length}` : '',
    blockedCount ? 'руководителя организации не переносим' : '',
  ].filter(Boolean)
  const touchedReal = [...chosen, ...removing].some((person) => !person.mock)
  const saved = touchedReal ? ' В базу это не записано.' : ''
  notice.value = parts.length ? `${parts.join(', ')}.${saved}` : 'Состав роли не изменился.'
  confirmOpen.value = false
  addOpen.value = false
  pickerError.value = ''
  pickedIds.value = []
  departmentNames.value = []
  positionNames.value = []
}

function assign() {
  pickerError.value = ''
  if (!targets.value.length && !dropped.value.length) {
    pickerError.value = mode.value === 'employees' ? 'Отметьте сотрудников.' : mode.value === 'department' ? 'Отметьте отделы.' : 'Отметьте должности.'
    return
  }
  if (conflicts.value.length) {
    addOpen.value = false
    confirmOpen.value = true
    return
  }
  apply(false)
}

function declineMove() {
  confirmOpen.value = false
  addOpen.value = true
}
</script>

<template>
  <section class="members">
    <div class="members__head">
      <div class="members__title">
        <h3>Сотрудники</h3>
        <span v-if="onlyMock">Пример</span>
      </div>
      <button v-if="!locked || members.length" type="button" @click="openPicker">{{ members.length ? 'Редактировать' : 'Добавить' }}</button>
    </div>
    <p v-if="notice" class="members__note">{{ notice }}</p>
    <AppDetailState v-if="!members.length" :icon="Peoples" title="В роли пока нет сотрудников"
      :description="locked ? undefined : 'Добавьте сотрудников, которым нужны права этой роли.'" />
    <div v-else class="catalog__sheet">
      <table>
        <thead>
          <tr>
            <th>Имя</th>
            <th>Отдел</th>
            <th>Должность</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="person in members" :key="person.id">
            <td>
              <strong>{{ person.fullName }}</strong>
              <em v-if="person.mock">Пример</em>
            </td>
            <td>{{ person.departmentName }}</td>
            <td>{{ person.positionName }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <AppModal :open="addOpen" tone="action" :title="members.length ? 'Сотрудники роли' : 'Добавить в роль'" @close="addOpen = false">
    <template #mark>
      <AppIcon :icon="Plus" size="xl" />
    </template>
    <div class="tabs">
      <button type="button" :data-on="mode === 'employees'" @click="setMode('employees')">Сотрудники</button>
      <button type="button" :data-on="mode === 'department'" @click="setMode('department')">Отдел</button>
      <button type="button" :data-on="mode === 'position'" @click="setMode('position')">Должность</button>
    </div>
    <p v-if="pickerError" class="app-alert" role="alert">
      <AppIcon :icon="Attention" size="sm" />
      <span>{{ pickerError }}</span>
    </p>
    <Transition name="pane" mode="out-in">
      <div v-if="mode === 'employees'" key="employees" class="picker">
        <AppDetailState v-if="!people.length" :icon="Peoples" title="Сотрудников нет" compact />
        <button
          v-for="person in people"
          :key="person.id"
          type="button"
          class="pick"
          :data-on="pickedIds.includes(person.id)"
          @click="togglePerson(person.id)"
        >
          <span class="pick__box" />
          <span>
            <strong>{{ person.fullName }} <em v-if="person.mock">Пример</em></strong>
            <small>{{ person.departmentName }} · {{ person.positionName }} · {{ roleCaption(person) }}</small>
          </span>
        </button>
      </div>
      <div v-else-if="mode === 'department'" key="department" class="picker">
        <AppDetailState v-if="!departments.length" :icon="BuildingOne" title="Отделов нет" compact />
        <div v-for="item in departments" :key="item.name" class="group" :data-on="departmentNames.includes(item.name)">
          <div class="group__bar">
            <button type="button" class="pick" :data-on="departmentNames.includes(item.name)" @click="departmentNames = toggleName(departmentNames, item.name)">
              <span class="pick__box" />
              <span>
                <strong>{{ item.name }} <em v-if="item.mock">Пример</em></strong>
                <small>{{ countLabel(peopleIn('departmentName', item.name).length) }}</small>
              </span>
            </button>
            <button type="button" class="group__expand" :data-open="openGroup === `department:${item.name}`" :aria-label="openGroup === `department:${item.name}` ? 'Свернуть' : 'Раскрыть'" @click="toggleGroup(`department:${item.name}`)">
              <AppIcon :icon="Down" size="sm" />
            </button>
          </div>
          <div class="group__clip" :data-open="openGroup === `department:${item.name}` ? 'true' : 'false'">
            <div class="group__people">
              <p v-if="!peopleIn('departmentName', item.name).length" class="group__none">В этом отделе пока никого.</p>
              <p v-for="person in peopleIn('departmentName', item.name)" :key="person.id">
                <strong>{{ person.fullName }} <em v-if="person.mock">Пример</em></strong>
                <span>{{ person.positionName }} · {{ roleCaption(person) }}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
      <div v-else key="position" class="picker">
        <AppDetailState v-if="!positions.length" :icon="IdCard" title="Должностей нет" compact />
        <div v-for="item in positions" :key="item.name" class="group" :data-on="positionNames.includes(item.name)">
          <div class="group__bar">
            <button type="button" class="pick" :data-on="positionNames.includes(item.name)" @click="positionNames = toggleName(positionNames, item.name)">
              <span class="pick__box" />
              <span>
                <strong>{{ item.name }} <em v-if="item.mock">Пример</em></strong>
                <small>{{ countLabel(peopleIn('positionName', item.name).length) }}</small>
              </span>
            </button>
            <button type="button" class="group__expand" :data-open="openGroup === `position:${item.name}`" :aria-label="openGroup === `position:${item.name}` ? 'Свернуть' : 'Раскрыть'" @click="toggleGroup(`position:${item.name}`)">
              <AppIcon :icon="Down" size="sm" />
            </button>
          </div>
          <div class="group__clip" :data-open="openGroup === `position:${item.name}` ? 'true' : 'false'">
            <div class="group__people">
              <p v-if="!peopleIn('positionName', item.name).length" class="group__none">На этой должности пока никого.</p>
              <p v-for="person in peopleIn('positionName', item.name)" :key="person.id">
                <strong>{{ person.fullName }} <em v-if="person.mock">Пример</em></strong>
                <span>{{ person.departmentName }} · {{ roleCaption(person) }}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </Transition>
    <template #actions>
      <div class="modal-actions">
        <AppButton class="action-back" variant="white" type="button" @click="addOpen = false">Отмена</AppButton>
        <AppButton type="button" @click="assign">{{ members.length && mode === 'employees' ? 'Сохранить' : 'Назначить' }}</AppButton>
      </div>
    </template>
  </AppModal>

  <AppModal :open="confirmOpen" tone="warn" title="Другая роль" @close="declineMove">
    <template #mark>
      <AppIcon :icon="Attention" size="xl" />
    </template>
    <p class="conflict__lead">У этих сотрудников уже есть другая роль. Перенести их сюда? Прежние права будут сняты.</p>
    <ul class="conflict__list">
      <li v-for="person in conflicts" :key="person.id">
        <strong>{{ person.fullName }}</strong>
        <span>{{ otherRole(person) }}</span>
      </li>
    </ul>
    <p v-if="clean.length" class="conflict__note">Без роли, добавятся вместе с переносом: {{ clean.map((person) => person.fullName).join(', ') }}.</p>
    <p v-if="already.length" class="conflict__note">Уже в этой роли: {{ already.map((person) => person.fullName).join(', ') }}.</p>
    <p v-if="dropped.length" class="conflict__note">С роли снимутся: {{ dropped.map((person) => person.fullName).join(', ') }}.</p>
    <p v-if="blocked.length" class="conflict__note">Системную роль руководителя изменить нельзя: {{ blocked.map((person) => person.fullName).join(', ') }}.</p>
    <template #actions>
      <div class="modal-actions">
        <AppButton class="action-back" variant="white" type="button" @click="declineMove">Не переносить</AppButton>
        <AppButton type="button" @click="apply(true)">Перенести</AppButton>
      </div>
    </template>
  </AppModal>
</template>

<style lang="scss" scoped>
.members {
  margin-top: 16px;
}

.members__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;

  h3 {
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

.members__title {
  display: flex;
  align-items: baseline;
  gap: 8px;

  span {
    color: var(--black-60);
    font-size: 13px;
  }
}

.members__note {
  margin: -4px 0 12px;
  color: var(--black-60);
  font-size: 14px;
}

.members td em,
.pick em,
.group__people em {
  margin-left: 8px;
  color: var(--black-60);
  font-family: var(--font-body);
  font-size: 13px;
  font-style: normal;
  font-weight: 400;
}

.group__none {
  margin: 0;
  color: var(--black-60);
  font-size: 14px;
}

.tabs {
  display: flex;
  gap: 18px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--white-80);

  button {
    padding: 0 0 10px;
    border: 0;
    background: transparent;
    color: var(--black-60);
    font-family: var(--font-heading);
    font-size: 14px;
    font-weight: 600;

    &[data-on='true'] {
      color: var(--violet);
      box-shadow: inset 0 -2px 0 var(--violet);
    }
  }
}

.picker {
  display: grid;
  gap: 8px;
  max-height: 320px;
  overflow: auto;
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
  transform: translateY(8px);
}

.group {
  border: 1px solid var(--white-70);
  border-radius: var(--radius-md);
  background: var(--white-100);

  &[data-on='true'] {
    border-color: var(--violet);
  }

  .pick {
    flex: 1;
    width: auto;
    min-width: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }
}

.group__bar {
  display: flex;
  align-items: stretch;
}

.group__expand {
  display: grid;
  flex: none;
  place-items: center;
  width: 44px;
  border: 0;
  border-left: 1px solid var(--white-80);
  background: transparent;
  color: var(--black-60);
  cursor: pointer;

  :deep(.app-icon) {
    display: grid;
    transition: transform 0.35s cubic-bezier(0.4, 0, 0.2, 1);
  }

  &[data-open='true'] {
    color: var(--violet);
  }

  &[data-open='true'] :deep(.app-icon) {
    transform: rotate(180deg);
  }
}

.group__clip {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.45s cubic-bezier(0.4, 0, 0.2, 1);

  &[data-open='true'] {
    grid-template-rows: 1fr;
  }
}

.group__people {
  min-height: 0;
  overflow: hidden;

  p {
    display: grid;
    gap: 2px;
    margin: 0;
    padding: 8px 14px 10px 44px;
    border-top: 1px solid var(--white-80);
  }

  strong {
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 14px;
    font-weight: 600;
  }

  span {
    color: var(--black-60);
    font-size: 13px;
  }
}

.pick {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  border: 1px solid var(--white-70);
  border-radius: var(--radius-md);
  background: var(--white-100);
  color: var(--black-100);
  font: inherit;
  text-align: left;
  cursor: pointer;

  > span:last-child {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  strong {
    display: block;
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 14px;
    font-weight: 600;
  }

  small {
    display: block;
    color: var(--black-60);
    font-size: 13px;
    line-height: 18px;
  }

  &[data-on='true'] {
    border-color: var(--violet);
  }
}

.pick__box {
  flex: 0 0 auto;
  width: 18px;
  height: 18px;
  border: 1px solid var(--white-60);
  border-radius: 4px;
  background: var(--white-100);

  .pick[data-on='true'] & {
    border-color: var(--violet);
    background: var(--violet);
    box-shadow: inset 0 0 0 4px var(--white-100);
  }
}

.conflict__lead {
  margin: 0;
  color: var(--black-70);
  font-size: 16px;
  line-height: 24px;
}

.conflict__list {
  display: grid;
  margin: 16px 0 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 0;
    border-top: 1px solid var(--white-80);
  }

  strong {
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 14px;
  }

  span {
    color: var(--black-60);
    font-size: 13px;
    text-align: right;
  }
}

.conflict__note {
  margin: 12px 0 0;
  color: var(--black-60);
  font-size: 14px;
  line-height: 20px;
}
</style>
