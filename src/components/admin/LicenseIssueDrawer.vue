<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { BuildingOne, Info, Ticket } from '@icon-park/vue-next'
import { platform, platformError, type Customer, type License, type Plan } from '@/api/platform'
import { AppButton, AppDrawer, AppIcon, AppSelect, AppTextField } from '@/components/ui'
import AppDateField from '@/components/ui/AppDateField.vue'
import AppDetailState from '@/components/ui/AppDetailState.vue'
import { licenseDateFormatter } from './license-display'
import { optional, useAdminValidation } from './validation'

const props = defineProps<{ open: boolean; customer?: Customer; initialPlanId?: string }>()
const emit = defineEmits<{ close: []; issued: [license: License] }>()
const customers = ref<Customer[]>([])
const plans = ref<Plan[]>([])
const pending = ref(false)
const loading = ref(false)
const error = ref('')
const form = reactive({ customerId: '', licensePlanId: '', startsAt: '', issuerServiceRef: '' })
const validation = useAdminValidation(form)
validation.rules.set('customerId', value => customerOptions.value.some(item => item.value === value) ? '' : 'Выберите активную организацию.')
validation.rules.set('licensePlanId', value => planOptions.value.some(item => item.value === value) ? '' : 'Выберите активный тариф.')
const customerOptions = computed(() => customers.value.filter(item => item.isActive).map(item => ({ value: item.id, label: item.name })))
const planOptions = computed(() => plans.value.filter(item => item.isActive).map(item => ({ value: item.id, label: item.name })))
const selectedPlan = computed(() => plans.value.find(item => item.id === form.licensePlanId))
const expiresAt = computed(() => {
  if (!selectedPlan.value) return ''
  const start = form.startsAt ? new Date(form.startsAt + 'T00:00:00Z') : new Date()
  start.setUTCDate(start.getUTCDate() + selectedPlan.value.durationDays)
  return Number.isFinite(start.getTime()) ? licenseDateFormatter.format(start) : '—'
})

watch(() => props.open, async (open, _, onCleanup) => {
  if (!open) return
  let current = true
  onCleanup(() => { current = false })
  Object.assign(form, { customerId: props.customer?.id ?? '', licensePlanId: '', startsAt: '', issuerServiceRef: '' })
  validation.reset()
  customers.value = []
  plans.value = []
  error.value = ''
  loading.value = true
  try {
    const [availableCustomers, availablePlans] = await Promise.all([
      props.customer ? Promise.resolve([props.customer]) : platform.customers(),
      platform.plans(),
    ])
    if (!current) return
    customers.value = availableCustomers
    plans.value = availablePlans
    if (planOptions.value.some(option => option.value === props.initialPlanId)) {
      form.licensePlanId = props.initialPlanId ?? ''
    }
  } catch (issue) {
    if (current) error.value = platformError(issue, 'Не удалось загрузить организации и тарифы.')
  } finally {
    if (current) loading.value = false
  }
})

function close() {
  if (!pending.value) emit('close')
}

async function submit() {
  if (pending.value || loading.value || !validation.valid()) return
  error.value = ''
  pending.value = true
  try {
    const license = await platform.issue({
      customerId: form.customerId, licensePlanId: form.licensePlanId,
      startsAt: form.startsAt ? new Date(form.startsAt + 'T00:00:00Z').toISOString() : undefined,
      issuerServiceRef: optional(form.issuerServiceRef),
    })
    emit('issued', license)
  } catch (issue) {
    error.value = platformError(issue, 'Не удалось выпустить лицензию. Проверьте организацию, тариф и период.')
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <AppDrawer admin :open="open" title="Выпустить лицензию" @close="close">
    <form id="admin-issue" class="admin-form" novalidate @submit.prevent="submit">
      <dl v-if="customer" class="admin-data">
        <dt>Организация</dt><dd>{{ customer.name }}</dd>
      </dl>
      <AppSelect v-else v-model="form.customerId" label="Организация" name="customerId" :options="customerOptions" searchable required :error="validation.error('customerId')" @blur="validation.touch('customerId')" />
      <AppSelect v-model="form.licensePlanId" label="Тариф" name="licensePlanId" :options="planOptions" searchable required :error="validation.error('licensePlanId')" @blur="validation.touch('licensePlanId')" />
      <AppDateField v-model="form.startsAt" label="Начало действия" name="startsAt" placeholder="С момента выпуска" />
      <AppTextField v-model="form.issuerServiceRef" label="Внешний идентификатор" name="issuerServiceRef" placeholder="Необязательно" maxlength="128" />
      <dl v-if="selectedPlan" class="admin-calculation">
        <div><dt>Окончание</dt><dd>{{ expiresAt }}</dd></div>
        <div><dt>Срок</dt><dd>{{ selectedPlan.durationDays }} дн.</dd></div>
      </dl>
      <p class="admin-hint admin-hint--icon"><AppIcon :icon="Info" size="sm" />Для выпуска нужна активная модель в тарифе.</p>
      <p v-if="loading" class="admin-hint" role="status">Загрузка…</p>
      <p v-else-if="error" class="admin-feedback" role="alert">{{ error }}</p>
      <AppDetailState v-else-if="!customerOptions.length" :icon="BuildingOne" title="Нет активных организаций"
        description="Добавьте активную организацию, чтобы выпустить лицензию." compact />
      <AppDetailState v-else-if="!planOptions.length" :icon="Ticket" title="Нет активных тарифов"
        description="Создайте активный тариф, чтобы выпустить лицензию." compact />
    </form>
    <template #footer>
      <AppButton class="action-back" variant="white" :disabled="pending" @click="close">Отмена</AppButton>
      <AppButton type="submit" form="admin-issue" :loading="pending" :disabled="loading || !customerOptions.length || !planOptions.length">Выпустить</AppButton>
    </template>
  </AppDrawer>
</template>
