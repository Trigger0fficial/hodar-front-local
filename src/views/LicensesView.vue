<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Attention, CloseWifi, Plus, Write } from '@icon-park/vue-next'
import {
  createLicense,
  listCustomers,
  listLicensePlans,
  listLicenses,
  resumeLicense,
  suspendLicense,
  type Customer,
  type IssuedLicense,
  type LicensePlan,
} from '@/api/customers'
import { isUnreachable, NETWORK_MESSAGE } from '@/api/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDateField from '@/components/ui/AppDateField.vue'
import AppDrawer from '@/components/ui/AppDrawer.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppSwitch from '@/components/ui/AppSwitch.vue'
import AppTextField from '@/components/ui/AppTextField.vue'

const licenses = ref<IssuedLicense[]>([])
const customers = ref<Customer[]>([])
const plans = ref<LicensePlan[]>([])
const loading = ref(true)
const loadError = ref('')
const open = ref(false)
const selected = ref<IssuedLicense | null>(null)
const editing = ref(false)
const pending = ref(false)
const formError = ref('')
const customerId = ref('')
const planId = ref('')
const sameAsPlan = ref(true)
const endsOn = ref('')
const issuer = ref('')

const customerOptions = computed(() => customers.value.map((item) => ({ value: item.id, label: item.name })))
const planOptions = computed(() => plans.value.filter((item) => item.isActive).map((item) => ({ value: item.id, label: item.name })))
const chosenPlan = computed(() => plans.value.find((item) => item.id === (selected.value?.licensePlan.id || planId.value)) ?? null)

function todayStamp() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00`)
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const tariffEnd = computed(() => {
  const days = chosenPlan.value?.durationDays ?? 0
  return days > 0 ? addDays(todayStamp(), days) : ''
})

function dayLabel(value: string) {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value))
}

function statusLabel(status: string) {
  if (status === 'issued') return 'Выдана'
  if (status === 'suspended') return 'Приостановлена'
  if (status === 'revoked') return 'Отозвана'
  return status
}

function expired(license: IssuedLicense) {
  return license.expiresAt.slice(0, 10) < todayStamp()
}

function moveLabel(license: IssuedLicense) {
  if (license.status === 'revoked') return ''
  if (license.status === 'suspended') return expired(license) ? '' : 'Возобновить'
  return 'Приостановить'
}

function openCreate() {
  selected.value = null
  editing.value = true
  customerId.value = ''
  planId.value = ''
  sameAsPlan.value = true
  endsOn.value = ''
  issuer.value = ''
  formError.value = ''
  open.value = true
}

function openLicense(license: IssuedLicense) {
  selected.value = license
  editing.value = false
  customerId.value = license.customer.id
  planId.value = license.licensePlan.id
  sameAsPlan.value = false
  endsOn.value = license.expiresAt.slice(0, 10)
  issuer.value = license.issuerServiceRef ?? ''
  formError.value = ''
  open.value = true
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const [licenseList, customerList, planList] = await Promise.all([
      listLicenses(),
      listCustomers(),
      listLicensePlans(),
    ])
    licenses.value = licenseList
    customers.value = customerList
    plans.value = planList
  } catch (error) {
    loadError.value = isUnreachable(error) ? NETWORK_MESSAGE : 'Не удалось загрузить лицензии.'
  } finally {
    loading.value = false
  }
}

function replace(next: IssuedLicense, previous?: IssuedLicense) {
  const index = licenses.value.findIndex((item) => item.id === next.id)
  const merged = {
    ...(previous ?? {}),
    ...next,
    customer: next.customer ?? previous?.customer,
    licensePlan: next.licensePlan ?? previous?.licensePlan,
  } as IssuedLicense
  if (index >= 0) licenses.value[index] = merged
  else licenses.value = [merged, ...licenses.value]
  if (selected.value?.id === merged.id || !selected.value) selected.value = merged
}

async function moveStatus() {
  const license = selected.value
  if (!license || pending.value) return
  pending.value = true
  formError.value = ''
  try {
    const next = license.status === 'suspended' ? await resumeLicense(license.id) : await suspendLicense(license.id)
    replace(next, license)
  } catch (error) {
    formError.value = isUnreachable(error) ? NETWORK_MESSAGE : 'Не удалось изменить статус лицензии.'
  } finally {
    pending.value = false
  }
}

async function save() {
  formError.value = ''
  const plan = chosenPlan.value
  const desired = sameAsPlan.value ? tariffEnd.value : endsOn.value
  if (!plan || !desired) {
    formError.value = 'Выберите тариф и дату окончания.'
    return
  }
  if (!selected.value && !customerId.value) {
    formError.value = 'Выберите клиента.'
    return
  }
  if (tariffEnd.value && desired < tariffEnd.value && !(selected.value && desired === selected.value.expiresAt.slice(0, 10))) {
    formError.value = 'Окончание лицензии не раньше окончания тарифа.'
    return
  }
  pending.value = true
  try {
    const days = plan.durationDays
    const start = addDays(desired, -days)
    if (selected.value && desired === selected.value.expiresAt.slice(0, 10)) {
      open.value = false
      return
    }
    const current = selected.value
    if (current?.isActive && current.startsAt.slice(0, 10) < desired && current.expiresAt.slice(0, 10) > start) {
      const paused = await suspendLicense(current.id)
      replace(paused, current)
    }
    const issued = await createLicense({
      customerId: current?.customer.id || customerId.value,
      licensePlanId: current?.licensePlan.id || plan.id,
      issuerServiceRef: issuer.value.trim() || undefined,
      startsAt: `${start}T12:00:00.000Z`,
    })
    replace(issued, current ?? undefined)
    open.value = false
    await load()
  } catch (error) {
    formError.value = isUnreachable(error) ? NETWORK_MESSAGE : 'Не удалось сохранить лицензию.'
  } finally {
    pending.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="catalog">
    <header class="catalog__header">
      <div>
        <p class="catalog__kicker">Доступ</p>
        <h1>Лицензии</h1>
      </div>
      <AppButton @click="openCreate">
        <AppIcon :icon="Plus" size="sm" />
        Выпустить лицензию
      </AppButton>
    </header>

    <div class="catalog__sheet">
      <p v-if="loading" class="catalog__state">Загружаем лицензии…</p>
      <p v-else-if="loadError" class="app-alert" :class="{ 'app-alert--warn': loadError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="loadError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ loadError }}</span>
      </p>
      <p v-else-if="!licenses.length" class="catalog__state">Лицензий пока нет.</p>
      <table v-else>
        <thead>
          <tr>
            <th>Номер</th>
            <th>Клиент</th>
            <th>Тариф</th>
            <th>Срок</th>
            <th>Статус</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="license in licenses" :key="license.id" class="catalog__row" @click="openLicense(license)">
            <td><strong>{{ license.licenseNumber }}</strong></td>
            <td>{{ license.customer?.name || 'Не указан' }}</td>
            <td>{{ license.licensePlan?.name || 'Не указан' }}</td>
            <td>{{ dayLabel(license.startsAt) }} — {{ dayLabel(license.expiresAt) }}</td>
            <td>
              <span class="catalog__status" :data-status="license.status">{{ statusLabel(license.status) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppDrawer :open="open" :title="selected ? 'Лицензия' : 'Новая лицензия'" @close="open = false">
      <template v-if="selected && selected.status !== 'revoked'" #tools>
        <button type="button" class="entity-pen" :data-on="editing" aria-label="Редактировать" @click="editing = !editing">
          <AppIcon :icon="Write" size="md" />
        </button>
      </template>
      <p v-if="formError" class="app-alert" :class="{ 'app-alert--warn': formError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="formError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ formError }}</span>
      </p>
      <div class="entity-fold" :data-open="editing || !selected">
        <div class="entity-fold__clip">
          <article v-if="selected" class="entity-card">
            <em :data-on="selected.status === 'issued'">{{ statusLabel(selected.status) }}</em>
            <strong>{{ selected.licenseNumber }}</strong>
            <small>{{ selected.customer?.name }} · {{ selected.licensePlan?.name }}</small>
            <small>{{ dayLabel(selected.startsAt) }} — {{ dayLabel(selected.expiresAt) }}</small>
            <AppButton
              v-if="moveLabel(selected)"
              variant="white"
              type="button"
              :disabled="pending"
              @click="moveStatus"
            >
              {{ moveLabel(selected) }}
            </AppButton>
            <p v-else-if="selected.status === 'revoked'" class="entity-note">Эту лицензию отозвали. Вернуть её нельзя.</p>
            <p v-else class="entity-note">Срок истёк, возобновить нельзя.</p>
          </article>
        </div>
        <div class="entity-fold__clip">
          <form class="entity-fields" novalidate @submit.prevent="save">
            <template v-if="!selected">
              <AppSelect v-model="customerId" label="Клиент" name="licenseCustomer" required :options="customerOptions" placeholder="Выберите клиента" />
              <AppSelect v-model="planId" label="Тариф" name="licensePlan" required :options="planOptions" placeholder="Выберите тариф" />
              <AppTextField v-model="issuer" label="Внешний номер" name="issuerServiceRef" placeholder="Необязательно" />
            </template>
            <AppSwitch v-model="sameAsPlan" name="licenseSameAsPlan" label="Дата лицензии такая же, как у тарифа" />
            <AppDateField
              :model-value="sameAsPlan ? tariffEnd : endsOn"
              label="Окончание лицензии"
              name="licenseEndsOn"
              :min="tariffEnd"
              :disabled="sameAsPlan"
              @update:model-value="endsOn = $event"
            />
            <p v-if="selected" class="entity-note">Новая дата выпускает следующую лицензию. Если текущая ещё действует, она приостановится, чтобы сроки не пересеклись.</p>
          </form>
        </div>
      </div>
      <template #footer>
        <div class="entity-actions">
          <AppButton variant="white" type="button" :disabled="pending" @click="open = false">Отмена</AppButton>
          <AppButton type="button" :loading="pending" :disabled="pending || (!editing && Boolean(selected))" @click="save">
            {{ pending ? 'Сохраняем…' : selected ? 'Сохранить' : 'Выпустить' }}
          </AppButton>
        </div>
      </template>
    </AppDrawer>
  </section>
</template>
