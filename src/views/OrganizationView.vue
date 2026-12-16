<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Attention, BuildingOne, CloseWifi, Delete, IdCard, Peoples, Plus, Write } from '@icon-park/vue-next'
import AppDetailState from '@/components/ui/AppDetailState.vue'
import {
  activateVenue,
  createDepartment,
  createPosition,
  createVenue,
  deactivateVenue,
  deleteDepartment,
  deletePosition,
  listDepartments,
  listPositions,
  listVenues,
  organizationError,
  tariffLimits,
  updateDepartment,
  updatePosition,
  updateVenue,
  type StructureItem,
  type Venue,
} from '@/api/organization'
import { NETWORK_MESSAGE } from '@/api/http'
import { currentUser } from '@/session'
import AppButton from '@/components/ui/AppButton.vue'
import AppDrawer from '@/components/ui/AppDrawer.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppTextArea from '@/components/ui/AppTextArea.vue'
import AppTextField from '@/components/ui/AppTextField.vue'

const venues = ref<Venue[]>([])
const maxVenues = ref<number | null>(null)
const loading = ref(true)
const loadError = ref('')
const open = ref(false)
const selected = ref<Venue | null>(null)
const editing = ref(false)
const pending = ref(false)
const formError = ref('')
const fieldErrors = reactive<Record<string, string>>({})
const form = reactive({ externalVenueId: '', name: '', address: '', timezone: '' })

const departments = ref<StructureItem[]>([])
const positions = ref<StructureItem[]>([])
const structureError = ref('')
const structureKind = ref<'department' | 'position' | ''>('')
const structureId = ref('')
const structureName = ref('')
const structureDescription = ref('')
const structureField = ref('')

const pinnedZones = [
  { value: 'Europe/Kaliningrad', label: 'Калининград, UTC+2' },
  { value: 'Europe/Moscow', label: 'Москва, UTC+3' },
  { value: 'Europe/Samara', label: 'Самара, UTC+4' },
  { value: 'Asia/Yekaterinburg', label: 'Екатеринбург, UTC+5' },
  { value: 'Asia/Omsk', label: 'Омск, UTC+6' },
  { value: 'Asia/Novosibirsk', label: 'Новосибирск, UTC+7' },
  { value: 'Asia/Krasnoyarsk', label: 'Красноярск, UTC+7' },
  { value: 'Asia/Irkutsk', label: 'Иркутск, UTC+8' },
  { value: 'Asia/Yakutsk', label: 'Якутск, UTC+9' },
  { value: 'Asia/Vladivostok', label: 'Владивосток, UTC+10' },
  { value: 'Asia/Magadan', label: 'Магадан, UTC+11' },
  { value: 'Asia/Kamchatka', label: 'Камчатка, UTC+12' },
]

const timezoneOptions = computed(() => {
  const supported = new Set(
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [],
  )
  const pinned = pinnedZones.filter((zone) => !supported.size || supported.has(zone.value))
  const pinnedIds = new Set(pinned.map((zone) => zone.value))
  const rest = [...supported]
    .filter((zone) => !pinnedIds.has(zone))
    .sort((left, right) => left.localeCompare(right))
    .map((zone) => ({ value: zone, label: zone.replaceAll('_', ' ') }))
  return [{ value: '', label: 'Не указан' }, ...pinned, ...rest]
})

const knownZones = computed(() => new Set(timezoneOptions.value.map((zone) => zone.value)))
const activeVenues = computed(() => venues.value.filter((venue) => venue.isActive).length)
const venueBlocked = computed(() => maxVenues.value !== null && activeVenues.value >= maxVenues.value)

function quotaLabel(count: number, one: string, few: string, many: string) {
  const mod10 = count % 10
  const mod100 = count % 100
  const word = mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
  return `${count} ${word}`
}

const venueLimitText = computed(() =>
  maxVenues.value === null
    ? ''
    : `В рамках тарифа можно добавить только ${quotaLabel(maxVenues.value, 'заведение', 'заведения', 'заведений')}. Этот лимит уже исчерпан.`,
)

function clearErrors() {
  formError.value = ''
  Object.keys(fieldErrors).forEach((key) => delete fieldErrors[key])
}

function resetForm() {
  form.externalVenueId = ''
  form.name = ''
  form.address = ''
  form.timezone = ''
  clearErrors()
}

function fill(venue: Venue) {
  form.externalVenueId = venue.externalVenueId
  form.name = venue.name
  form.address = venue.address ?? ''
  form.timezone = venue.timezone ?? ''
}

function resetStructure() {
  departments.value = []
  positions.value = []
  structureError.value = ''
  structureKind.value = ''
  structureId.value = ''
  structureName.value = ''
  structureDescription.value = ''
  structureField.value = ''
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const [venueList, limits] = await Promise.all([listVenues(), tariffLimits()])
    venues.value = venueList
    maxVenues.value = limits.maxVenues
  } catch (error) {
    loadError.value = organizationError(error, 'Не удалось загрузить заведения.')
  } finally {
    loading.value = false
  }
}

async function loadStructure(venueId: string) {
  structureError.value = ''
  try {
    const [departmentList, positionList] = await Promise.all([
      listDepartments(venueId),
      listPositions(venueId),
    ])
    departments.value = departmentList
    positions.value = positionList
  } catch (error) {
    structureError.value = organizationError(error, 'Не удалось загрузить отделы и должности.')
  }
}

function openCreate() {
  selected.value = null
  editing.value = true
  resetForm()
  resetStructure()
  open.value = true
}

async function openVenue(venue: Venue) {
  selected.value = venue
  editing.value = false
  fill(venue)
  clearErrors()
  resetStructure()
  open.value = true
  await loadStructure(venue.id)
}

function lengthError(value: string, max: number, empty: string, long: string, required: boolean) {
  const text = value.trim()
  if (!text) return required ? empty : ''
  if (text.length > max) return long
  return ''
}

function validate() {
  fieldErrors.externalVenueId = selected.value
    ? ''
    : lengthError(form.externalVenueId, 255, 'Укажите внешний код.', 'Код не длиннее 255 символов.', true)
  fieldErrors.name = lengthError(form.name, 255, 'Укажите название.', 'Название не длиннее 255 символов.', true)
  fieldErrors.timezone =
    form.timezone && !knownZones.value.has(form.timezone)
      ? 'Выберите часовой пояс из списка.'
      : form.timezone.length > 100
        ? 'Часовой пояс не длиннее 100 символов.'
        : ''
  return !fieldErrors.externalVenueId && !fieldErrors.name && !fieldErrors.timezone
}

async function save() {
  formError.value = ''
  if (!validate()) return
  pending.value = true
  try {
    if (!selected.value) {
      const created = await createVenue({
        externalVenueId: form.externalVenueId.trim(),
        name: form.name.trim(),
        address: form.address.trim() || undefined,
        timezone: form.timezone || undefined,
      })
      selected.value = created
      editing.value = false
      fill(created)
      await loadStructure(created.id)
    } else {
      const next = await updateVenue(selected.value.id, {
        name: form.name.trim(),
        address: form.address.trim(),
        timezone: form.timezone,
      })
      selected.value = next
      fill(next)
      editing.value = false
    }
    await load()
  } catch (error) {
    formError.value = organizationError(error, 'Не удалось сохранить заведение.')
  } finally {
    pending.value = false
  }
}

function refuseDelete() {
  formError.value = 'Удалить заведение нельзя: такого запроса на сервере нет.'
}

async function setActive(active: boolean) {
  if (!selected.value || pending.value) return
  pending.value = true
  formError.value = ''
  try {
    const next = active ? await activateVenue(selected.value.id) : await deactivateVenue(selected.value.id)
    selected.value = next
    fill(next)
    await load()
  } catch (error) {
    formError.value = organizationError(error, active ? 'Не удалось включить заведение.' : 'Не удалось выключить заведение.')
  } finally {
    pending.value = false
  }
}

function startStructure(kind: 'department' | 'position', item?: StructureItem) {
  structureKind.value = kind
  structureId.value = item?.id ?? ''
  structureName.value = item?.name ?? ''
  structureDescription.value = item?.description ?? ''
  structureField.value = ''
  formError.value = ''
}

function validateStructure() {
  const text = structureName.value.trim()
  structureField.value = !text
    ? structureKind.value === 'department'
      ? 'Укажите название отдела.'
      : 'Укажите название должности.'
    : text.length > 255
      ? 'Название не длиннее 255 символов.'
      : structureDescription.value.trim().length > 2000
        ? 'Описание не длиннее 2000 символов.'
        : ''
  return !structureField.value
}

async function saveStructure() {
  if (!selected.value || !structureKind.value || !validateStructure()) return
  pending.value = true
  formError.value = ''
  const body = {
    name: structureName.value.trim(),
    description: structureDescription.value.trim(),
  }
  try {
    if (structureKind.value === 'department') {
      if (structureId.value) await updateDepartment(selected.value.id, structureId.value, body)
      else await createDepartment(selected.value.id, { name: body.name, description: body.description || undefined })
    } else if (structureId.value) {
      await updatePosition(selected.value.id, structureId.value, body)
    } else {
      await createPosition(selected.value.id, { name: body.name, description: body.description || undefined })
    }
    structureKind.value = ''
    await loadStructure(selected.value.id)
  } catch (error) {
    formError.value = organizationError(error, 'Не удалось сохранить запись.')
  } finally {
    pending.value = false
  }
}

async function removeStructure(kind: 'department' | 'position', id: string) {
  if (!selected.value || pending.value) return
  pending.value = true
  formError.value = ''
  try {
    if (kind === 'department') await deleteDepartment(selected.value.id, id)
    else await deletePosition(selected.value.id, id)
    if (structureId.value === id) structureKind.value = ''
    await loadStructure(selected.value.id)
  } catch (error) {
    formError.value = organizationError(error, 'Не удалось удалить запись.')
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
        <p class="catalog__kicker">{{ currentUser?.organizationName || 'Организация' }}</p>
        <h1>Организация</h1>
      </div>
      <span v-if="loading || loadError || venues.length" class="limit">
        <AppButton :disabled="venueBlocked" @click="openCreate">
          <AppIcon :icon="Plus" size="sm" />
          Добавить заведение
        </AppButton>
        <span v-if="venueBlocked" class="limit__tip" role="tooltip">{{ venueLimitText }}</span>
      </span>
    </header>

    <div v-if="!loading && !loadError && !venues.length" class="empty">
      <span class="empty__mark">
        <AppIcon :icon="BuildingOne" size="display" />
      </span>
      <p>Заведений пока нет. Добавьте первое, чтобы открыть отделы и сотрудников.</p>
      <span class="limit limit--center">
        <AppButton :disabled="venueBlocked" @click="openCreate">
          <AppIcon :icon="Plus" size="sm" />
          Добавить заведение
        </AppButton>
        <span v-if="venueBlocked" class="limit__tip" role="tooltip">{{ venueLimitText }}</span>
      </span>
    </div>

    <div v-else class="catalog__sheet">
      <p v-if="loading" class="catalog__state">Загружаем заведения…</p>
      <p v-else-if="loadError" class="app-alert" :class="{ 'app-alert--warn': loadError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="loadError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ loadError }}</span>
      </p>
      <table v-else>
        <thead>
          <tr>
            <th>Название</th>
            <th>Код</th>
            <th>Адрес</th>
            <th>Часовой пояс</th>
            <th>Статус</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="venue in venues" :key="venue.id" class="catalog__row" @click="openVenue(venue)">
            <td><strong>{{ venue.name }}</strong></td>
            <td>{{ venue.externalVenueId }}</td>
            <td>{{ venue.address || 'Не указан' }}</td>
            <td>{{ venue.timezone || 'Не указан' }}</td>
            <td>
              <span class="catalog__status" :data-on="venue.isActive">
                {{ venue.isActive ? 'Активно' : 'Выключено' }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppDrawer :open="open" :wide="Boolean(selected)" :title="selected ? 'Заведение' : 'Новое заведение'" @close="open = false">
      <template v-if="selected" #tools>
        <AppButton class="venue-delete" variant="white" size="sm" type="button" :disabled="pending" @click="refuseDelete">
          Удалить заведение
        </AppButton>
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
              <span>{{ selected.externalVenueId }}</span>
              <strong>{{ selected.name }}</strong>
              <small>{{ selected.address || 'Адрес не указан' }}</small>
              <small>{{ selected.timezone || 'Часовой пояс не указан' }}</small>
              <em :data-on="selected.isActive">{{ selected.isActive ? 'Активно' : 'Выключено' }}</em>
            </article>
          </div>
        </div>
        <div class="entity-fold__clip">
          <form class="entity-fields" novalidate @submit.prevent="save">
            <AppTextField
              v-if="!selected"
              v-model="form.externalVenueId"
              label="Внешний код"
              name="externalVenueId"
              required
              maxlength="255"
              placeholder="caf-central"
              :error="fieldErrors.externalVenueId"
              @blur="validate()"
            />
            <p v-else class="entity-note">Код {{ selected.externalVenueId }} не меняется.</p>
            <AppTextField
              v-model="form.name"
              label="Название"
              name="venueName"
              required
              maxlength="255"
              placeholder="Центральный зал"
              :error="fieldErrors.name"
              @blur="validate()"
            />
            <AppTextArea v-model="form.address" label="Адрес" name="address" placeholder="ул. Ленина, 12" />
            <AppSelect
              v-model="form.timezone"
              label="Часовой пояс"
              name="timezone"
              searchable
              :options="timezoneOptions"
              :error="fieldErrors.timezone"
              @blur="validate()"
            />
          </form>
        </div>
      </div>

      <div v-if="selected" class="pair">
        <section>
          <div class="pair__head">
            <h3>Отделы</h3>
            <button type="button" class="icon-btn" aria-label="Добавить отдел" @click="startStructure('department')">
              <AppIcon :icon="Plus" size="sm" />
            </button>
          </div>
          <p v-if="structureError" class="entity-note">{{ structureError }}</p>
          <AppDetailState v-else-if="!departments.length" :icon="Peoples" title="Отделов пока нет"
            description="Добавьте отдел кнопкой с плюсом." compact />
          <ul v-else>
            <li v-for="item in departments" :key="item.id">
              <button type="button" @click="startStructure('department', item)">
                <strong>{{ item.name }}</strong>
                <small>{{ item.description || 'Без описания' }}</small>
              </button>
              <button type="button" class="icon-btn icon-btn--danger" aria-label="Удалить отдел" @click="removeStructure('department', item.id)">
                <AppIcon :icon="Delete" size="sm" />
              </button>
            </li>
          </ul>
        </section>
        <section>
          <div class="pair__head">
            <h3>Должности</h3>
            <button type="button" class="icon-btn" aria-label="Добавить должность" @click="startStructure('position')">
              <AppIcon :icon="Plus" size="sm" />
            </button>
          </div>
          <AppDetailState v-if="!positions.length" :icon="IdCard" title="Должностей пока нет"
            description="Добавьте должность кнопкой с плюсом." compact />
          <ul v-else>
            <li v-for="item in positions" :key="item.id">
              <button type="button" @click="startStructure('position', item)">
                <strong>{{ item.name }}</strong>
                <small>{{ item.description || 'Без описания' }}</small>
              </button>
              <button type="button" class="icon-btn icon-btn--danger" aria-label="Удалить должность" @click="removeStructure('position', item.id)">
                <AppIcon :icon="Delete" size="sm" />
              </button>
            </li>
          </ul>
        </section>
      </div>

      <form v-if="selected && structureKind" class="entity-fields structure" novalidate @submit.prevent="saveStructure">
        <AppTextField
          v-model="structureName"
          :label="structureKind === 'department' ? 'Название отдела' : 'Название должности'"
          name="structureName"
          required
          maxlength="255"
          :error="structureField"
          @blur="validateStructure()"
        />
        <AppTextArea v-model="structureDescription" label="Описание" name="structureDescription" maxlength="2000" />
        <div class="entity-actions">
          <AppButton class="action-back" variant="white" type="button" :disabled="pending" @click="structureKind = ''">Отмена</AppButton>
          <AppButton type="submit" :loading="pending" :disabled="pending">
            {{ structureId ? 'Сохранить' : 'Добавить' }}
          </AppButton>
        </div>
      </form>

      <div v-if="selected" class="status-row">
        <AppButton variant="white" type="button" :disabled="pending" @click="setActive(!selected.isActive)">
          {{ selected.isActive ? 'Выключить заведение' : 'Включить заведение' }}
        </AppButton>
      </div>

      <template #footer>
        <div class="entity-actions">
          <AppButton class="action-back" variant="white" type="button" :disabled="pending" @click="open = false">Закрыть</AppButton>
          <AppButton type="button" :loading="pending" :disabled="pending || (!editing && Boolean(selected))" @click="save">
            {{ pending ? 'Сохраняем…' : selected ? 'Сохранить' : 'Создать' }}
          </AppButton>
        </div>
      </template>
    </AppDrawer>
  </section>
</template>

<style lang="scss" scoped>
.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  margin-top: 28px;

  h3 {
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 18px;
    font-weight: 600;
  }

  ul {
    display: grid;
    gap: 8px;
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
    align-items: center;
  }

  li > button:first-child {
    display: grid;
    gap: 2px;
    padding: 10px 12px;
    border: 1px solid var(--white-70);
    border-radius: var(--radius-md);
    background: var(--white-100);
    text-align: left;

    strong {
      color: var(--black-100);
      font-family: var(--font-heading);
      font-size: 14px;
    }

    small {
      color: var(--black-60);
      font-size: 13px;
    }
  }
}

.pair__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.icon-btn {
  display: grid;
  place-items: center;
  flex: none;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid var(--white-70);
  border-radius: 50%;
  background: var(--white-100);
  color: var(--violet);
  cursor: pointer;

  &--danger {
    color: var(--red);
    border-color: var(--red);
  }
}

.venue-delete {
  flex: none;
  border-color: var(--red);
  color: var(--red);
}

.structure {
  margin-top: 20px;
}

.status-row {
  display: grid;
  justify-items: end;
  gap: 12px;
  margin-top: 20px;
}

@media (max-width: 800px) {
  .pair {
    grid-template-columns: 1fr;
  }
}
</style>
