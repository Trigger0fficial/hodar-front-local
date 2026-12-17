<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { BuildingOne, CheckOne, Cube, Info, Lock, Mail, Ticket, User } from '@icon-park/vue-next'
import AppDetailState from '@/components/ui/AppDetailState.vue'
import { platform, platformError, type Customer, type License, type LicenseAction, type PlanDetail, type PlanModel } from '@/api/platform'
import AdminList from '@/components/admin/AdminList.vue'
import AdminStatus from '@/components/admin/AdminStatus.vue'
import LicenseIssueDrawer from '@/components/admin/LicenseIssueDrawer.vue'
import ModelAttachDrawer from '@/components/admin/ModelAttachDrawer.vue'
import { formatLicenseDate, licensePeriod, licenseStatus } from '@/components/admin/license-display'
import { useAdminList } from '@/components/admin/useAdminList'
import { emailPattern, optional, useAdminValidation, uuidPattern } from '@/components/admin/validation'
import { AppButton, AppDrawer, AppIcon, AppModal, AppSelect, AppSwitch, AppTextArea, AppTextField } from '@/components/ui'

const list = useAdminList(platform.customers, item => item.name)
const { byId, rows, loading, error: listError } = list
const columns = ['Организация', 'ИНН', 'Контакты', 'Лицензия', 'Состояние'].map(label => ({ label }))
const licenseList = useAdminList(platform.licenses, item => item.licenseNumber)
const { loading: licensesLoading, error: licensesLoadError } = licenseList
const licensesByCustomer = computed(() => {
  const grouped = new Map<string, License[]>()
  for (const item of licenseList.items.value) {
    const items = grouped.get(item.customer.id)
    if (items) items.push(item)
    else grouped.set(item.customer.id, [item])
  }
  return grouped
})
const mode = ref<'create' | 'detail' | null>(null)
const customer = ref<Customer>()
const pending = ref(false)
const detailLoading = ref(false)
const error = ref('')
const notice = ref('')
const inviteOpen = ref(false)
const inviteError = ref('')
const licenses = computed(() => licensesByCustomer.value.get(customer.value?.id ?? '') ?? [])
const selectedLicenseId = ref('')
const licenseError = ref('')
const licenseBusy = ref(false)
const picker = ref(false)
const issuing = ref(false)
const reissuePlanId = ref<string>()
const confirmRevoke = ref(false)
function activeLicense(items: License[]) {
  return items.filter(item => licenseStatus(item).state === 'active')
    .sort((left, right) => Date.parse(right.expiresAt) - Date.parse(left.expiresAt))[0]
}
const effectiveLicense = computed(() => activeLicense(licenses.value))
function licenseCell(customerId: string) {
  const items = licensesByCustomer.value.get(customerId) ?? []
  const item = activeLicense(items) ?? items[0]
  if (!item) return { state: 'absent', label: 'Отсутствует' } as const
  const status = licenseStatus(item)
  if (status.state === 'active') return { ...status, label: 'До ' + formatLicenseDate(item.expiresAt) }
  if (status.state === 'expired') return { ...status, label: 'Срок вышел' }
  return status
}
const selectedLicense = computed(() => licenses.value.find(item => item.id === selectedLicenseId.value) ?? effectiveLicense.value ?? licenses.value[0])
const selectedStatus = computed(() => licenseStatus(selectedLicense.value).state)
const modelPlan = computed(() => selectedLicense.value?.licensePlan)
const modelLinks = ref<PlanModel[]>([])
const modelsLoading = ref(false)
const modelsError = ref('')
const modelNotice = ref('')
const attachingModel = ref(false)

watch(() => mode.value === 'detail' ? modelPlan.value?.id : undefined, async (id, _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  modelLinks.value = []
  modelNotice.value = ''
  modelsError.value = ''
  modelsLoading.value = Boolean(id)
  if (!id) return
  try {
    const result = await platform.plan(id)
    if (current) modelLinks.value = result.models
  } catch (issue) {
    if (current) modelsError.value = platformError(issue, 'Не удалось загрузить модели тарифа.')
  } finally {
    if (current) modelsLoading.value = false
  }
})

function onModelAttached(updated: PlanDetail) {
  modelLinks.value = updated.models
  modelsError.value = ''
  modelNotice.value = 'Модель подключена к тарифу.'
  attachingModel.value = false
}
let detailRequest = 0

const initial = {
  name: '', legalName: '', inn: '', contactEmail: '', contactPhone: '', legalAddress: '',
  customerTypeId: '', timezone: 'Europe/Moscow',
}
const form = reactive({ ...initial })
const active = ref(true)
const invitation = reactive({ managerEmail: '', managerFullName: '' })
const validation = useAdminValidation(form)
validation.rules.set('name', value => value ? '' : 'Укажите название организации.')
validation.rules.set('customerTypeId', value => !value || uuidPattern.test(value) ? '' : 'Введите корректный UUID.')
validation.rules.set('contactEmail', value => !value || emailPattern.test(value) ? '' : 'Введите корректный email.')
const invitationValidation = useAdminValidation(invitation)
invitationValidation.rules.set('managerEmail', value => emailPattern.test(value) ? '' : 'Введите корректный email.')
invitationValidation.rules.set('managerFullName', value => value ? '' : 'Укажите ФИО руководителя.')
const timezones = ['Europe/Moscow', ...Intl.supportedValuesOf('timeZone').filter(zone => zone !== 'Europe/Moscow')]
  .map(zone => ({ value: zone, label: zone }))
const details = computed(() => {
  const item = customer.value
  if (!item) return []

  const entries = [
    ['Контактный email', item.contactEmail],
    ['Телефон', item.contactPhone],
    ['ИНН', item.inn],
    ['Часовой пояс', item.timezone],
    ['Юридическое название', item.legalName],
    ['Юридический адрес', item.legalAddress],
    ['Тип клиента', item.customerType?.name],
  ] as const
  return entries.filter(([, value]) => value?.trim())
})

function create() {
  detailRequest++
  Object.assign(form, initial)
  validation.reset()
  active.value = true
  error.value = ''
  mode.value = 'create'
}

async function open(id: string) {
  const request = ++detailRequest
  customer.value = byId.value.get(id)
  Object.assign(invitation, { managerEmail: '', managerFullName: '' })
  invitationValidation.reset()
  error.value = ''
  notice.value = ''
  selectedLicenseId.value = ''
  licenseError.value = ''
  detailLoading.value = true
  mode.value = 'detail'
  await loadCustomer(id, request)
  if (request === detailRequest) detailLoading.value = false
}

async function loadCustomer(id: string, request: number) {
  try {
    const current = await platform.customer(id)
    if (request === detailRequest) customer.value = current
  } catch (issue) {
    if (request === detailRequest) error.value = platformError(issue, 'Не удалось загрузить организацию.')
  }
}

function close() {
  if (pending.value || licenseBusy.value || picker.value || confirmRevoke.value || issuing.value || inviteOpen.value) return
  detailRequest++
  mode.value = null
}

function startIssue(planId?: string) {
  picker.value = false
  reissuePlanId.value = planId
  issuing.value = true
}

function chooseLicense() {
  if (licenses.value.length) picker.value = true
  else startIssue()
}

function storeLicense(result: License) {
  licenseList.store(result)
  selectedLicenseId.value = result.id
  licenseError.value = ''
  error.value = ''
}

function onIssued(result: License) {
  storeLicense(result)
  issuing.value = false
}

async function changeLicense(action: LicenseAction) {
  const item = selectedLicense.value
  if (!item || licenseBusy.value) return
  licenseBusy.value = true
  licenseError.value = ''
  try {
    storeLicense(await platform.changeLicense(item.id, action))
  } catch (issue) {
    licenseError.value = platformError(issue, 'Не удалось изменить состояние лицензии.')
  } finally {
    licenseBusy.value = false
    confirmRevoke.value = false
  }
}

async function submit() {
  if (pending.value || !validation.valid()) return
  pending.value = true
  error.value = ''
  try {
    const result = await platform.createCustomer({
      name: form.name.trim(), legalName: optional(form.legalName), inn: optional(form.inn),
      contactEmail: optional(form.contactEmail), contactPhone: optional(form.contactPhone),
      customerTypeId: optional(form.customerTypeId), legalAddress: optional(form.legalAddress),
      timezone: form.timezone, isActive: active.value,
    })
    list.store(result)
    void open(result.id)
  } catch (issue) {
    error.value = platformError(issue, 'Не удалось создать организацию. Проверьте данные.')
  } finally {
    pending.value = false
  }
}

async function invite() {
  if (pending.value || detailLoading.value || !customer.value?.isActive || !effectiveLicense.value || !invitationValidation.valid()) return
  pending.value = true
  notice.value = ''
  inviteError.value = ''
  try {
    await platform.provision(customer.value.id, {
      managerEmail: invitation.managerEmail.trim(),
      managerFullName: invitation.managerFullName.trim(),
    })
    notice.value = 'Если аккаунт руководителя ещё не активирован, ему отправлено письмо с приглашением.'
    inviteOpen.value = false
  } catch (issue) {
    inviteError.value = platformError(issue, 'Не удалось отправить приглашение. Проверьте действующую лицензию и email руководителя.')
  } finally {
    pending.value = false
  }
}

function openInvite() {
  inviteError.value = ''
  invitationValidation.reset()
  inviteOpen.value = true
}
</script>

<template>
  <AdminList title="Организации" action="Добавить организацию" empty="Организаций пока нет"
    :columns="columns" :rows="rows" :loading="loading" :error="listError"
    @create="create" @select="open" @retry="list.load">
    <template #cells="{ id }">
      <td><span class="admin-cell"><AppIcon :icon="BuildingOne" size="md" />{{ byId.get(id)?.name }}</span></td>
      <td>{{ byId.get(id)?.inn || '—' }}</td>
      <td><span class="admin-cell"><span>{{ byId.get(id)?.contactEmail || '—' }}<small>{{ byId.get(id)?.contactPhone }}</small></span></span></td>
      <td>
        <span v-if="licensesLoading" class="admin-hint">Загрузка…</span>
        <button v-else-if="licensesLoadError" type="button" class="admin-status-retry" @click.stop="licenseList.load">Повторить</button>
        <AdminStatus v-else v-bind="licenseCell(id)" />
      </td>
      <td><AdminStatus :label="byId.get(id)?.isActive ? 'Активна' : 'Неактивна'" :state="byId.get(id)?.isActive ? 'active' : 'inactive'" /></td>
    </template>
  </AdminList>

  <AppDrawer admin :open="mode !== null && !issuing && !attachingModel" :title="mode === 'create' ? 'Новая организация' : customer?.name || 'Организация'" @close="close">
    <form v-if="mode === 'create'" id="admin-customer" class="admin-form" novalidate @submit.prevent="submit">
      <section class="admin-block">
        <h3>Реквизиты</h3>
        <AppTextField v-model="form.name" label="Название" name="name" required maxlength="255" :error="validation.error('name')" @blur="validation.touch('name')" />
        <AppTextField v-model="form.legalName" label="Юридическое название" name="legalName" maxlength="255" />
        <div class="admin-grid">
          <AppTextField v-model="form.inn" label="ИНН" name="inn" maxlength="30" />
          <AppTextField v-model="form.customerTypeId" label="Тип клиента (UUID)" name="customerTypeId" maxlength="36" :error="validation.error('customerTypeId')" @blur="validation.touch('customerTypeId')" />
        </div>
        <AppTextArea v-model="form.legalAddress" label="Юридический адрес" name="legalAddress" :rows="2" maxlength="500" />
        <AppSelect v-model="form.timezone" label="Часовой пояс" name="timezone" :options="timezones" searchable />
      </section>
      <section class="admin-block">
        <h3>Контакты</h3>
        <AppTextField v-model="form.contactEmail" label="Контактный email" name="contactEmail" type="email" maxlength="255" :error="validation.error('contactEmail')" @blur="validation.touch('contactEmail')" />
        <AppTextField v-model="form.contactPhone" label="Телефон" name="contactPhone" type="tel" mask="phone" />
        <AppSwitch v-model="active" label="Организация активна" name="isActive" />
      </section>
      <p v-if="error" class="admin-feedback" role="alert">{{ error }}</p>
    </form>
    <div v-else-if="customer" class="admin-form admin-customer-detail">
      <section class="admin-block">
        <AdminStatus :label="customer.isActive ? 'Активна' : 'Неактивна'" :state="customer.isActive ? 'active' : 'inactive'" />
        <dl class="admin-data">
          <template v-for="[label, value] in details" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></template>
        </dl>
      </section>
      <section class="admin-block">
        <h3>Лицензия</h3>
        <p v-if="licensesLoading" class="admin-hint" role="status">Загрузка лицензий…</p>
        <template v-else-if="licensesLoadError">
          <p class="admin-feedback" role="alert">Не удалось загрузить лицензии организации.</p>
          <AppButton variant="white" class="admin-section-action" @click="licenseList.load">Повторить загрузку</AppButton>
        </template>
        <template v-else-if="selectedLicense">
          <div class="admin-license-card">
            <div class="admin-license-card__header">
              <strong>{{ selectedLicense.licensePlan.name }}</strong>
              <AdminStatus v-bind="licenseStatus(selectedLicense)" />
            </div>
            <span class="admin-hint">{{ licensePeriod(selectedLicense) }}</span>
            <small class="admin-hint">{{ selectedLicense.licenseNumber }}</small>
          </div>
          <div class="admin-license-actions">
            <AppButton variant="white" size="sm" :disabled="licenseBusy" @click="chooseLicense">Выбрать лицензию</AppButton>
            <AppButton v-if="selectedStatus === 'suspended'" size="sm" :disabled="licenseBusy" @click="changeLicense('resume')">Возобновить</AppButton>
            <AppButton v-if="selectedLicense.status === 'issued' && selectedStatus !== 'expired'" variant="white" size="sm" :disabled="licenseBusy" @click="changeLicense('suspend')">Приостановить</AppButton>
            <AppButton v-if="selectedLicense.status !== 'revoked'" variant="white" class="admin-danger" size="sm" :disabled="licenseBusy" @click="confirmRevoke = true">Отозвать</AppButton>
            <AppButton v-if="customer.isActive && (selectedStatus === 'expired' || selectedStatus === 'revoked')" size="sm" :disabled="licenseBusy" @click="startIssue(selectedLicense.licensePlan.id)">Перевыпустить</AppButton>
          </div>
        </template>
        <template v-else-if="!licenseError">
          <AppDetailState compact :icon="Ticket" title="Лицензий пока нет" />
          <AppButton v-if="customer.isActive" class="admin-section-action" @click="chooseLicense">Выпустить лицензию</AppButton>
        </template>
        <p v-if="licenseError" class="admin-feedback" role="alert">{{ licenseError }}</p>
      </section>
      <section class="admin-block">
        <h3>Модели по тарифу</h3>
        <p v-if="licensesLoading || modelsLoading" class="admin-hint" role="status">Загрузка моделей…</p>
        <p v-else-if="modelsError || licensesLoadError" class="admin-feedback" role="alert">{{ modelsError || 'Не удалось определить тариф по лицензии.' }}</p>
        <AppDetailState v-else-if="!modelPlan" compact :icon="Cube" title="Тариф ещё не выбран"
          description="Модели появятся после выпуска лицензии." />
        <template v-else>
          <ul v-if="modelLinks.length" class="admin-org-models">
            <li v-for="{ modelCatalogItem: model } in modelLinks" :key="model.id" class="admin-cell">
              <AppIcon :icon="Cube" size="lg" />
              <span><strong>{{ model.name }}</strong><small>{{ model.externalModelId }}</small></span>
              <AdminStatus v-if="model.status !== 'active'" state="inactive" label="Неактивна" />
            </li>
          </ul>
          <AppDetailState v-else compact :icon="Cube" title="Модели ещё не подключены" />
        </template>
        <template v-if="modelPlan">
          <p class="admin-hint admin-hint--icon"><AppIcon :icon="Info" size="sm" />Тариф {{ modelPlan.name }} · применяется ко всем его лицензиям</p>
          <AppButton variant="white" class="admin-section-action" :disabled="!modelPlan.isActive || modelsLoading"
            @click="attachingModel = true">Добавить комплекс</AppButton>
        </template>
        <p v-if="modelNotice" class="admin-feedback" role="status">{{ modelNotice }}</p>
      </section>
      <section class="admin-block admin-customer-detail__space">
        <h3>Клиентское пространство</h3>
        <AppDetailState v-if="notice" role="status" :icon="CheckOne" title="Клиентское пространство готово" :description="notice" />
        <AppDetailState v-else-if="!customer.isActive" :icon="Lock" title="Организация неактивна" description="Приглашение руководителя доступно для активной организации." />
        <AppDetailState v-else-if="effectiveLicense" :icon="Mail" title="Пригласите руководителя" description="Руководитель получит письмо со ссылкой для активации аккаунта." />
        <AppDetailState v-else-if="!licensesLoading && !licensesLoadError" :icon="Lock" title="Требуется действующая лицензия" description="После её активации можно отправить приглашение руководителю." />
      </section>
    </div>
    <p v-if="mode === 'detail' && error" class="admin-feedback" role="alert">{{ error }}</p>
    <template #footer>
      <AppButton class="action-back" v-if="mode === 'create'" variant="white" :disabled="pending" @click="close">Отмена</AppButton>
      <AppButton v-if="mode === 'create'" type="submit" form="admin-customer" :loading="pending">Создать организацию</AppButton>
      <AppButton v-else :disabled="detailLoading || licensesLoading || Boolean(licensesLoadError) || !customer?.isActive || !effectiveLicense || licenseBusy" @click="openInvite">Отправить приглашение</AppButton>
    </template>
  </AppDrawer>

  <AppModal :open="inviteOpen" title="Приглашение руководителя" compact @close="!pending && (inviteOpen = false)">
      <form id="admin-invite" class="admin-form admin-invite-form" novalidate @submit.prevent="invite">
        <AppTextField v-model="invitation.managerFullName" label="ФИО руководителя" name="managerFullName" placeholder="Иванов Иван Иванович" maxlength="255" required :error="invitationValidation.error('managerFullName')" @blur="invitationValidation.touch('managerFullName')">
          <template #leading><AppIcon :icon="User" size="sm" /></template>
        </AppTextField>
        <AppTextField v-model="invitation.managerEmail" label="Email руководителя" name="managerEmail" type="email" placeholder="manager@example.ru" maxlength="255" required :error="invitationValidation.error('managerEmail')" @blur="invitationValidation.touch('managerEmail')">
          <template #leading><AppIcon :icon="Mail" size="sm" /></template>
        </AppTextField>
        <p v-if="inviteError" class="admin-feedback" role="alert">{{ inviteError }}</p>
      </form>
    <template #actions>
      <AppButton class="action-back" variant="white" :disabled="pending" @click="inviteOpen = false">Отмена</AppButton>
      <AppButton type="submit" form="admin-invite" :loading="pending">Отправить</AppButton>
    </template>
  </AppModal>

  <AppModal :open="picker" title="Лицензии организации" compact @close="picker = false">
    <div class="admin-license-picker">
      <button v-for="item in licenses" :key="item.id" type="button" class="admin-license-card"
        :aria-pressed="selectedLicense?.id === item.id" @click="selectedLicenseId = item.id; picker = false">
        <span class="admin-license-card__header">
          <strong>{{ item.licensePlan.name }}</strong>
          <AdminStatus v-bind="licenseStatus(item)" />
        </span>
        <span class="admin-hint">{{ licensePeriod(item) }}</span>
      </button>
    </div>
    <template #actions>
      <AppButton class="action-back" variant="white" @click="picker = false">Отмена</AppButton>
      <AppButton v-if="customer?.isActive" @click="startIssue()">Создать новую</AppButton>
    </template>
  </AppModal>

  <AppModal :open="confirmRevoke" title="Отозвать лицензию?" compact @close="!licenseBusy && (confirmRevoke = false)">
    Восстановить лицензию после отзыва нельзя.
    <template #actions>
      <AppButton class="action-back" variant="white" :disabled="licenseBusy" @click="confirmRevoke = false">Отмена</AppButton>
      <AppButton class="admin-revoke" :loading="licenseBusy" @click="changeLicense('revoke')">Отозвать</AppButton>
    </template>
  </AppModal>

  <LicenseIssueDrawer :open="issuing" :customer="customer" :initial-plan-id="reissuePlanId"
    @close="issuing = false" @issued="onIssued" />
  <ModelAttachDrawer :open="attachingModel" :plans="[]" :fixed-plan="modelPlan"
    :context="customer && modelPlan ? customer.name + ' / Тариф ' + modelPlan.name : undefined"
    @close="attachingModel = false" @attached="onModelAttached" />
</template>
