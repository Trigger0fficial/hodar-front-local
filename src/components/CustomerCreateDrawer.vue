<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { Attention, CloseWifi, Mail, Phone, Write } from '@icon-park/vue-next'
import {
  allowPlanModel,
  createCustomer,
  createLicense,
  createLicensePlan,
  customerActivity,
  customerErrorText,
  listCatalogModels,
  listLicensePlans,
  listLicenses,
  provisionCustomer,
  resumeLicense,
  suspendLicense,
  syncCatalogModel,
  updateCustomer,
  type CatalogModel,
  type Customer,
  type CustomerDraft,
  type IssuedLicense,
  type LicensePlan,
  type OrganizationActivity,
} from '@/api/customers'
import { formatGrouped, numericDigits } from '@/format-number'
import { ApiError, isUnreachable, NETWORK_MESSAGE } from '@/api/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDateField from '@/components/ui/AppDateField.vue'
import AppDrawer from '@/components/ui/AppDrawer.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppSwitch from '@/components/ui/AppSwitch.vue'
import AppTextArea from '@/components/ui/AppTextArea.vue'
import AppTextField from '@/components/ui/AppTextField.vue'

const props = defineProps<{
  customer?: Customer | null
}>()

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ created: []; saved: [] }>()
const editing = computed(() => Boolean(props.customer))
const expanded = ref(false)
const stageHeight = ref<string | undefined>()

const steps = computed(() => {
  const items = [
    { id: 'client', label: 'Клиент' },
    { id: 'model', label: 'Модель' },
    { id: 'plan', label: 'Тариф' },
    { id: 'license', label: 'Лицензия' },
  ]
  if (editing.value) items.push({ id: 'activity', label: 'Активность' })
  return items
})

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
  const pinned = pinnedZones.filter((zone) => supported.has(zone.value))
  const pinnedIds = new Set(pinned.map((zone) => zone.value))
  const rest = [...supported]
    .filter((zone) => !pinnedIds.has(zone))
    .sort((left, right) => left.localeCompare(right))
    .map((zone) => ({ value: zone, label: zone.replaceAll('_', ' ') }))
  return [...pinned, ...rest]
})

const step = ref(0)
const motion = ref<'step-next' | 'step-back' | 'reveal'>('step-next')
const pending = ref(false)
const pendingLabel = ref('Создаём…')
const formError = ref('')
const formErrorTone = ref<'danger' | 'warn'>('danger')
const fieldErrors = reactive<Record<string, string>>({})
const touched = reactive<Record<string, boolean>>({})
const formRef = ref<HTMLElement | null>(null)

const created = reactive({
  customerId: '',
  modelId: '',
  planId: '',
  linked: false,
  licensed: false,
  provisioned: false,
})

const models = ref<CatalogModel[]>([])
const plans = ref<LicensePlan[]>([])
const licenses = ref<IssuedLicense[]>([])
const modelMode = ref<'pick' | 'new'>('pick')
const planMode = ref<'pick' | 'new'>('pick')
const planEntry = ref<'days' | 'date'>('days')
const sectionEdit = ref('')
const selectedModelId = ref('')
const selectedPlanId = ref('')
const sessionPlanId = ref('')
const linkedKey = ref('')
const issuedKey = ref('')
const activity = ref<OrganizationActivity | null>(null)
const activityError = ref('')

const form = reactive({
  name: '',
  legalName: '',
  inn: '',
  contactEmail: '',
  managerFullName: '',
  contactPhone: '',
  legalAddress: '',
  timezone: 'Europe/Moscow',
  isActive: true,
  modelExternalId: '',
  modelName: '',
  modelPurpose: '',
  modelArchitecture: '',
  modelDescription: '',
  modelActive: true,
  planName: '',
  planDescription: '',
  maxVenues: '1',
  maxEmployeesPerVenue: '20',
  price: '0',
  durationDays: '30',
  planEndsOn: '',
  planActive: true,
  licenseSameAsPlan: true,
  licenseEndsOn: '',
  startsAt: '',
  issuerServiceRef: '',
})

const stepFields: Record<number, string[]> = {
  0: ['name', 'legalName', 'inn', 'contactEmail', 'managerFullName', 'contactPhone', 'legalAddress', 'timezone'],
  1: ['modelExternalId', 'modelName', 'modelPurpose', 'modelArchitecture', 'modelDescription'],
  2: ['planName', 'planDescription', 'maxVenues', 'maxEmployeesPerVenue', 'price', 'durationDays'],
  3: ['startsAt', 'issuerServiceRef'],
}

function blank(value: string) {
  return value.trim()
}

function innControlDigit(value: string, coefficients: number[]) {
  const sum = coefficients.reduce((total, coefficient, index) => total + coefficient * Number(value[index]), 0)
  return (sum % 11) % 10
}

function innError(value: string) {
  if (!value) return ''
  if (!/^\d{10}$|^\d{12}$/.test(value)) return 'ИНН состоит из 10 или 12 цифр.'
  const valid =
    value.length === 10
      ? innControlDigit(value, [2, 4, 10, 3, 5, 9, 4, 6, 8]) === Number(value[9])
      : innControlDigit(value, [7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) === Number(value[10]) &&
        innControlDigit(value, [3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) === Number(value[11])
  return valid ? '' : 'Проверьте ИНН: контрольная цифра не сходится.'
}

function phoneError(value: string) {
  if (!value) return ''
  const digits = value.replace(/\D/g, '')
  if (digits.startsWith('7')) {
    return digits.length === 11 ? '' : 'Укажите телефон полностью: +7 (999) 000-00-00.'
  }
  if (digits.length < 8 || digits.length > 15) return 'Укажите телефон с кодом страны.'
  return ''
}

function emailError(value: string, required: boolean) {
  if (!value) return required ? 'Укажите почту руководителя.' : ''
  if (value.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
    return 'Укажите почту в виде name@company.ru.'
  }
  return ''
}

function wholeNumber(value: string, empty: string, low: string, min: number) {
  const text = numericDigits(value)
  if (!text) return empty
  if (Number(text) < min) return low
  return ''
}

function todayStamp() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function fieldMessage(key: string) {
  if (key === 'name') {
    const name = blank(form.name)
    if (!name) return 'Укажите название.'
    if (name.length > 255) return 'Название не длиннее 255 символов.'
  }
  if (key === 'legalName' && blank(form.legalName).length > 255) {
    return 'Юридическое название не длиннее 255 символов.'
  }
  if (key === 'inn') return innError(blank(form.inn))
  if (key === 'contactEmail') return emailError(blank(form.contactEmail), true)
  if (key === 'managerFullName') {
    const name = blank(form.managerFullName)
    if (!name) return 'Укажите ФИО руководителя.'
    if (name.length > 255) return 'ФИО не длиннее 255 символов.'
  }
  if (key === 'contactPhone') return phoneError(blank(form.contactPhone))
  if (key === 'legalAddress' && blank(form.legalAddress).length > 500) {
    return 'Адрес не длиннее 500 символов.'
  }
  if (key === 'timezone' && !timezoneOptions.value.some((option) => option.value === form.timezone)) {
    return 'Выберите часовой пояс из списка.'
  }
  if (key === 'modelExternalId') {
    const value = blank(form.modelExternalId)
    if (!value) return 'Укажите внешний код модели.'
    if (value.length > 100) return 'Код не длиннее 100 символов.'
  }
  if (key === 'modelName') {
    const value = blank(form.modelName)
    if (!value) return 'Укажите название модели.'
    if (value.length > 150) return 'Название не длиннее 150 символов.'
  }
  if (key === 'modelPurpose' && blank(form.modelPurpose).length > 255) {
    return 'Назначение не длиннее 255 символов.'
  }
  if (key === 'modelArchitecture') {
    const value = blank(form.modelArchitecture)
    if (!value) return 'Укажите тип модели.'
    if (value.length > 100) return 'Тип не длиннее 100 символов.'
  }
  if (key === 'planName') {
    const value = blank(form.planName)
    if (!value) return 'Укажите название тарифа.'
    if (value.length > 150) return 'Название не длиннее 150 символов.'
  }
  if (key === 'maxVenues') {
    return wholeNumber(form.maxVenues, 'Укажите лимит заведений.', 'Лимит заведений не меньше 1.', 1)
  }
  if (key === 'maxEmployeesPerVenue') {
    return wholeNumber(
      form.maxEmployeesPerVenue,
      'Укажите лимит сотрудников.',
      'Лимит сотрудников не меньше 1.',
      1,
    )
  }
  if (key === 'price') {
    return wholeNumber(form.price, 'Укажите цену.', 'Цена не меньше 0.', 0)
  }
  if (key === 'durationDays') {
    return wholeNumber(form.durationDays, 'Укажите срок в днях.', 'Срок не меньше 1 дня.', 1)
  }
  if (key === 'startsAt' && blank(form.startsAt) && blank(form.startsAt) > todayStamp()) {
    return 'Начало лицензии не может быть в будущем: иначе клиент ещё не активен.'
  }
  if (key === 'issuerServiceRef' && blank(form.issuerServiceRef).length > 128) {
    return 'Внешний номер не длиннее 128 символов.'
  }
  return ''
}

function showField(key: string) {
  const message = fieldMessage(key)
  if (message) fieldErrors[key] = message
  else delete fieldErrors[key]
}

function blurField(key: string) {
  touched[key] = true
  showField(key)
}

function editField(key: string) {
  if (touched[key]) showField(key)
}

function needChoice(message: string) {
  formError.value = message
  formErrorTone.value = 'danger'
  return false
}

function validateStep(index: number) {
  formError.value = ''
  if (index === 4) return true
  if (editing.value && index === 1 && modelMode.value === 'pick' && !selectedModelId.value) return true
  if (editing.value && index === 2 && planMode.value === 'pick' && !selectedPlanId.value) return true
  if (
    editing.value &&
    index === 3 &&
    !ownLicense.value &&
    !selectedPlanId.value &&
    planMode.value !== 'new'
  ) {
    return true
  }
  if (index === 1 && modelMode.value === 'pick') {
    return selectedModelId.value ? true : needChoice('Выберите модель или создайте новую.')
  }
  if (index === 2 && planMode.value === 'pick') {
    return selectedPlanId.value ? true : needChoice('Выберите тариф или создайте новый.')
  }
  if (index === 3) {
    if (form.licenseSameAsPlan) {
      return tariffEnd.value ? true : needChoice('Сначала укажите срок тарифа.')
    }
    if (!form.licenseEndsOn) return needChoice('Выберите дату окончания лицензии.')
    const currentEnd = ownLicense.value?.expiresAt.slice(0, 10)
    if (editing.value && currentEnd && form.licenseEndsOn === currentEnd) return true
    if (tariffEnd.value && form.licenseEndsOn < tariffEnd.value) {
      return needChoice('Окончание лицензии не раньше окончания тарифа.')
    }
    return true
  }
  if (index === 4) return true
  const fields = index === 0 && editing.value
    ? stepFields[index].filter((key) => key !== 'managerFullName')
    : stepFields[index]
  for (const key of fields) {
    touched[key] = true
    showField(key)
  }
  const invalid = fields.some((key) => fieldErrors[key])
  if (invalid) return false
  if (index === 0 && !editing.value && !form.isActive) {
    return needChoice('Оставьте клиента активным: без этого лицензия не выпустится.')
  }
  if (index === 1 && !form.modelActive) {
    return needChoice('Модель должна быть активна, иначе её нельзя включить в тариф.')
  }
  if (index === 2 && !form.planActive) {
    return needChoice('Тариф должен быть активен, иначе лицензия не выпустится.')
  }
  return true
}

function goBack(index: number) {
  if (pending.value || index >= step.value) return
  motion.value = 'step-back'
  step.value = index
  formError.value = ''
}

function forward() {
  if (!validateStep(step.value) || step.value >= steps.value.length - 1) return
  motion.value = 'step-next'
  step.value += 1
  formError.value = ''
  focusPane()
}

function focusPane() {
  nextTick(() => {
    formRef.value?.querySelector<HTMLElement>('.wizard__pane input, .wizard__pane textarea')?.focus()
  })
}

function optional(value: string) {
  const text = blank(value)
  return text || undefined
}

function customerBody(): CustomerDraft {
  const body: CustomerDraft = {
    name: blank(form.name),
    contactEmail: blank(form.contactEmail),
    timezone: form.timezone,
    isActive: editing.value ? form.isActive : true,
  }
  const legalName = optional(form.legalName)
  const inn = optional(form.inn)
  const contactPhone = optional(form.contactPhone)
  const legalAddress = optional(form.legalAddress)
  if (legalName) body.legalName = legalName
  if (inn) body.inn = inn
  if (contactPhone) body.contactPhone = contactPhone
  if (legalAddress) body.legalAddress = legalAddress
  return body
}

function chainError(error: unknown, fallback: string) {
  if (isUnreachable(error)) return NETWORK_MESSAGE
  if (error instanceof ApiError) {
    const text = error.message.toLowerCase()
    if (error.status === 409 && text.includes('email')) return 'Эта почта руководителя уже занята.'
    if (error.status === 409 && text.includes('overlapping')) {
      return 'У клиента уже есть лицензия на этот срок.'
    }
    if (text.includes('expired')) return 'Срок лицензии истёк, возобновить её нельзя.'
    if (text.includes('revoked')) return 'Отозванную лицензию нельзя вернуть.'
    if (error.status === 403) return 'Доступ по лицензии не открылся. Проверьте тариф и модель.'
    if (text.includes('active model')) return 'В тарифе нет активной модели.'
    if (text.includes('invitation')) return 'Приглашение не отправилось. Нажмите «Создать» ещё раз.'
  }
  return customerErrorText(error) === 'Не удалось сохранить клиента. Попробуйте ещё раз.'
    ? fallback
    : customerErrorText(error)
}

function count(value: string) {
  return Number(numericDigits(value))
}

function licenseWindow() {
  const days = planDurationDays()
  const end = form.licenseSameAsPlan ? tariffEnd.value : form.licenseEndsOn
  if (!end || days < 1) return null
  return { end, start: addDays(end, -days), days }
}

async function submit() {
  if (pending.value) return
  for (let index = 0; index < steps.value.length; index += 1) {
    if (!validateStep(index)) {
      motion.value = index > step.value ? 'step-next' : 'step-back'
      step.value = index
      if (expanded.value) sectionEdit.value = steps.value[index]?.id ?? ''
      return
    }
  }

  pending.value = true
  formError.value = ''
  let licensePaused = false
  try {
    if (editing.value && props.customer) {
      pendingLabel.value = 'Сохраняем клиента…'
      await updateCustomer(props.customer.id, customerBody())
      created.customerId = props.customer.id
    } else if (!created.customerId) {
      pendingLabel.value = 'Сохраняем клиента…'
      const customer = await createCustomer(customerBody())
      created.customerId = customer.id
    }

    let modelId = selectedModelId.value
    if (modelMode.value === 'new') {
      pendingLabel.value = 'Сохраняем модель…'
      const model = await syncCatalogModel({
        externalModelId: blank(form.modelExternalId),
        name: blank(form.modelName),
        purpose: optional(form.modelPurpose),
        architecture: blank(form.modelArchitecture),
        status: form.modelActive ? 'active' : 'inactive',
        description: optional(form.modelDescription),
        syncedAt: new Date().toISOString(),
      })
      modelId = model.id
      selectedModelId.value = model.id
      created.modelId = model.id
    } else if (modelId) {
      created.modelId = modelId
    }

    let planId = selectedPlanId.value
    if (planMode.value === 'new') {
      if (!sessionPlanId.value) {
        pendingLabel.value = 'Сохраняем тариф…'
        const plan = await createLicensePlan({
          name: blank(form.planName),
          description: optional(form.planDescription),
          maxVenues: count(form.maxVenues),
          maxEmployeesPerVenue: count(form.maxEmployeesPerVenue),
          price: count(form.price),
          currency: 'RUB',
          durationDays: count(form.durationDays),
          isActive: form.planActive,
        })
        sessionPlanId.value = plan.id
        plans.value = [plan, ...plans.value]
      }
      planId = sessionPlanId.value
      selectedPlanId.value = planId
      created.planId = planId
    } else if (planId) {
      created.planId = planId
    }

    const pair = modelId && planId ? `${planId}:${modelId}` : ''
    if (pair && pair !== linkedKey.value) {
      pendingLabel.value = 'Подключаем модель…'
      const plan = plans.value.find((item) => item.id === planId)
      const already = plan?.models?.some((item) => item.modelCatalogItem?.id === modelId)
      if (!already) await allowPlanModel(planId, modelId)
      linkedKey.value = pair
      created.linked = true
    }

    const span = licenseWindow()
    const nextKey = span && planId ? `${planId}:${span.end}` : ''
    const current = ownLicense.value
    const shouldIssue = Boolean(nextKey) && nextKey !== issuedKey.value
    if (shouldIssue && span && planId) {
      if (
        current?.isActive &&
        current.startsAt.slice(0, 10) < span.end &&
        current.expiresAt.slice(0, 10) > span.start
      ) {
        pendingLabel.value = 'Приостанавливаем текущую лицензию…'
        await suspendLicense(current.id)
        licensePaused = true
        current.isActive = false
      }
      pendingLabel.value = 'Выпускаем лицензию…'
      const issued = await createLicense({
        customerId: created.customerId,
        licensePlanId: planId,
        issuerServiceRef: optional(form.issuerServiceRef),
        startsAt: `${span.start}T12:00:00.000Z`,
      })
      replaceLicense(issued)
      issuedKey.value = nextKey
      created.licensed = true
      licensePaused = false
    }

    if (!editing.value && !created.provisioned) {
      pendingLabel.value = 'Отправляем приглашение…'
      await provisionCustomer(created.customerId, blank(form.contactEmail), blank(form.managerFullName))
      created.provisioned = true
    }
    if (editing.value) emit('saved')
    else emit('created')
    reset()
    open.value = false
  } catch (error) {
    const invitationPending = !editing.value && created.licensed && !created.provisioned
    formErrorTone.value = !invitationPending && isUnreachable(error) ? 'warn' : 'danger'
    formError.value = licensePaused
      ? 'Текущая лицензия приостановлена, но новая не выпустилась. Повторите сохранение.'
      : invitationPending
        ? 'Клиент и лицензия уже созданы, но приглашение не ушло. Нажмите «Создать» ещё раз.'
        : chainError(error, editing.value ? 'Не удалось сохранить клиента.' : 'Не удалось завершить создание. Проверьте шаг и повторите.')
  } finally {
    pending.value = false
  }
}

function reset() {
  step.value = 0
  form.name = ''
  form.legalName = ''
  form.inn = ''
  form.contactEmail = ''
  form.managerFullName = ''
  form.contactPhone = ''
  form.legalAddress = ''
  form.timezone = 'Europe/Moscow'
  form.isActive = true
  form.modelExternalId = ''
  form.modelName = ''
  form.modelPurpose = ''
  form.modelArchitecture = ''
  form.modelDescription = ''
  form.modelActive = true
  form.planName = ''
  form.planDescription = ''
  form.maxVenues = '1'
  form.maxEmployeesPerVenue = '20'
  form.price = '0'
  form.durationDays = '30'
  form.planEndsOn = addDays(todayStamp(), 30)
  form.planActive = true
  form.licenseSameAsPlan = true
  form.licenseEndsOn = ''
  form.startsAt = ''
  planEntry.value = 'days'
  sectionEdit.value = ''
  form.issuerServiceRef = ''
  formError.value = ''
  created.customerId = ''
  created.modelId = ''
  created.planId = ''
  created.linked = false
  created.licensed = false
  created.provisioned = false
  modelMode.value = models.value.length ? 'pick' : 'new'
  planMode.value = plans.value.length ? 'pick' : 'new'
  selectedModelId.value = ''
  selectedPlanId.value = ''
  sessionPlanId.value = ''
  linkedKey.value = ''
  issuedKey.value = ''
  expanded.value = false
  Object.keys(fieldErrors).forEach((key) => {
    delete fieldErrors[key]
  })
  Object.keys(touched).forEach((key) => {
    delete touched[key]
  })
}

function onPrimary() {
  if (!expanded.value && step.value < steps.value.length - 1) forward()
  else submit()
}

function chooseModel(id: string) {
  selectedModelId.value = id
  modelMode.value = 'pick'
  formError.value = ''
}

function choosePlan(id: string) {
  selectedPlanId.value = id
  planMode.value = 'pick'
  formError.value = ''
}

function showCards(kind: 'model' | 'plan') {
  formError.value = ''
  if (kind === 'model') modelMode.value = 'pick'
  else planMode.value = 'pick'
}

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00`)
  date.setDate(date.getDate() + days)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function daysBetween(start: string, end: string) {
  const from = new Date(`${start}T12:00:00`).getTime()
  const to = new Date(`${end}T12:00:00`).getTime()
  return Math.round((to - from) / 86400000)
}

function syncEndFromDays() {
  const days = Number(numericDigits(form.durationDays))
  if (!Number.isInteger(days) || days < 1) return
  form.planEndsOn = addDays(todayStamp(), days)
}

function syncDaysFromEnd() {
  if (!form.planEndsOn) return
  const days = daysBetween(todayStamp(), form.planEndsOn)
  if (days < 1) {
    fieldErrors.durationDays = 'Дата окончания должна быть позже сегодняшнего дня.'
    return
  }
  form.durationDays = formatGrouped(String(days))
  delete fieldErrors.durationDays
}

function activityWhen(value: string | null) {
  if (!value) return ''
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value))
}

async function loadActivity(id: string) {
  activityError.value = ''
  try {
    activity.value = await customerActivity(id)
  } catch {
    activity.value = null
    activityError.value = 'Не удалось загрузить активность организации.'
  }
}

function startNew(kind: 'model' | 'plan') {
  formError.value = ''
  if (kind === 'model') {
    modelMode.value = 'new'
    selectedModelId.value = ''
  } else {
    planMode.value = 'new'
    selectedPlanId.value = ''
  }
}

function planDurationDays() {
  if (planMode.value === 'pick') {
    const plan = plans.value.find((item) => item.id === selectedPlanId.value)
    if (plan) return plan.durationDays
  }
  return Number(numericDigits(form.durationDays)) || 0
}

const tariffEnd = computed(() => {
  if (planMode.value === 'new' && form.planEndsOn) return form.planEndsOn
  const days = planDurationDays()
  return days > 0 ? addDays(todayStamp(), days) : ''
})

const selectedModel = computed(() => models.value.find((item) => item.id === selectedModelId.value) ?? null)
const selectedPlan = computed(() => plans.value.find((item) => item.id === selectedPlanId.value) ?? null)
const ownLicense = computed(
  () =>
    licenses.value.find((item) => item.customer?.id === props.customer?.id && item.isActive) ??
    licenses.value.find((item) => item.customer?.id === props.customer?.id) ??
    null,
)

function showSummary(id: string) {
  if (!editing.value) return false
  return !(expanded.value && sectionEdit.value === id)
}

function toggleSection(id: string) {
  sectionEdit.value = sectionEdit.value === id ? '' : id
}

function moveTo(index: number) {
  if (pending.value || index === step.value) return
  if (!editing.value && index > step.value) return
  motion.value = index > step.value ? 'step-next' : 'step-back'
  step.value = index
  formError.value = ''
}

const clientFacts = computed(() =>
  [
    ['Название', form.name],
    ['Юридическое название', form.legalName],
    ['ИНН', form.inn],
    ['Почта', form.contactEmail],
    ['Телефон', form.contactPhone],
    ['Адрес', form.legalAddress],
    ['Часовой пояс', timezoneOptions.value.find((item) => item.value === form.timezone)?.label ?? form.timezone],
    ['Статус', form.isActive ? 'Активен' : 'Выключен'],
  ].filter(([, value]) => value),
)

function dayLabel(value: string) {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value))
}

function licenseStatus(status: string) {
  if (status === 'issued') return 'Выдана'
  if (status === 'suspended') return 'Приостановлена'
  if (status === 'revoked') return 'Отозвана'
  return status
}

const licenseExpired = computed(() => {
  const license = ownLicense.value
  if (!license) return false
  return license.expiresAt.slice(0, 10) < todayStamp()
})

const licenseMove = computed(() => {
  const license = ownLicense.value
  if (!license || license.status === 'revoked') return null
  if (license.status === 'suspended') {
    if (licenseExpired.value) return null
    return 'Возобновить'
  }
  return 'Приостановить'
})

function replaceLicense(next: IssuedLicense) {
  const index = licenses.value.findIndex((item) => item.id === next.id)
  if (index >= 0) licenses.value[index] = { ...licenses.value[index], ...next }
  else licenses.value = [next, ...licenses.value]
}

async function runLicenseMove() {
  const license = ownLicense.value
  if (!license || !licenseMove.value || pending.value) return
  pending.value = true
  pendingLabel.value = license.status === 'suspended' ? 'Возобновляем лицензию…' : 'Приостанавливаем лицензию…'
  formError.value = ''
  try {
    const next = license.status === 'suspended' ? await resumeLicense(license.id) : await suspendLicense(license.id)
    replaceLicense({
      ...license,
      ...next,
      customer: next.customer ?? license.customer,
      licensePlan: next.licensePlan ?? license.licensePlan,
    })
  } catch (error) {
    formErrorTone.value = isUnreachable(error) ? 'warn' : 'danger'
    formError.value = chainError(error, 'Не удалось изменить статус лицензии.')
  } finally {
    pending.value = false
  }
}

async function loadCatalogs() {
  const [modelList, planList, licenseList] = await Promise.all([
    listCatalogModels(),
    listLicensePlans(),
    listLicenses(),
  ])
  models.value = modelList
  plans.value = planList
  licenses.value = licenseList
}

function fillCustomer(customer: {
  name: string
  legalName?: string | null
  inn?: string | null
  contactEmail?: string | null
  contactPhone?: string | null
  legalAddress?: string | null
  timezone?: string | null
  isActive: boolean
}) {
  form.name = customer.name
  form.legalName = customer.legalName ?? ''
  form.inn = customer.inn ?? ''
  form.contactEmail = customer.contactEmail ?? ''
  form.contactPhone = customer.contactPhone ?? ''
  form.legalAddress = customer.legalAddress ?? ''
  form.timezone = customer.timezone || 'Europe/Moscow'
  form.isActive = customer.isActive
}

const stageRef = ref<HTMLElement | null>(null)

let stageTimer = 0

async function toggleExpanded() {
  const node = stageRef.value
  const from = node?.getBoundingClientRect().height ?? 0
  motion.value = 'reveal'
  expanded.value = !expanded.value
  if (!expanded.value) sectionEdit.value = ''
  await nextTick()
  const nextPane = node?.querySelector<HTMLElement>(
    expanded.value ? '[data-pane="all"]' : '[data-pane="step"]',
  )
  const to = nextPane?.offsetHeight ?? from
  stageHeight.value = `${from}px`
  requestAnimationFrame(() => {
    stageHeight.value = `${to}px`
  })
  window.clearTimeout(stageTimer)
  stageTimer = window.setTimeout(() => {
    stageHeight.value = undefined
  }, 680)
}

async function openDrawer() {
  expanded.value = false
  step.value = 0
  formError.value = ''
  reset()
  activity.value = null
  activityError.value = ''
  let catalogsFailed = false
  try {
    await loadCatalogs()
  } catch {
    catalogsFailed = true
  }
  if (!form.modelName && models.value.length) modelMode.value = 'pick'
  if (!form.planName && plans.value.length) planMode.value = 'pick'
  if (catalogsFailed) {
    formError.value = 'Не удалось загрузить готовые модели, тарифы и лицензии.'
    formErrorTone.value = 'danger'
  }
  if (!props.customer) {
    focusPane()
    return
  }
  await loadActivity(props.customer.id)
  fillCustomer(props.customer)
  created.customerId = props.customer.id
  created.provisioned = true
  const own =
    licenses.value.find((item) => item.customer?.id === props.customer?.id && item.isActive) ??
    licenses.value.find((item) => item.customer?.id === props.customer?.id)
  if (own) {
    selectedPlanId.value = own.licensePlan.id
    planMode.value = 'pick'
    form.licenseSameAsPlan = false
    form.licenseEndsOn = own.expiresAt.slice(0, 10)
    const plan = plans.value.find((item) => item.id === own.licensePlan.id)
    const modelId = plan?.models?.find((item) => item.modelCatalogItem?.id)?.modelCatalogItem?.id
    if (modelId) {
      selectedModelId.value = modelId
      modelMode.value = 'pick'
      created.modelId = modelId
      created.linked = true
    }
    created.planId = own.licensePlan.id
    created.licensed = true
    issuedKey.value = `${own.licensePlan.id}:${own.expiresAt.slice(0, 10)}`
    if (created.modelId) linkedKey.value = `${own.licensePlan.id}:${created.modelId}`
  }
  focusPane()
}

watch(open, (value) => {
  if (value) openDrawer()
})
</script>

<template>
  <AppDrawer
    :open="open"
    :wide="expanded"
    :title="editing ? 'Клиент' : 'Новый клиент'"
    @close="open = false"
  >
    <template v-if="editing" #tools>
      <button type="button" class="pen pen--head" :data-on="expanded" :aria-label="expanded ? 'Свернуть' : 'Редактировать'" @click="toggleExpanded">
        <AppIcon :icon="Write" size="md" />
      </button>
    </template>
    <form ref="formRef" class="wizard-form" novalidate @submit.prevent="onPrimary">
      <div class="steps-clip" :class="{ 'steps-clip--hidden': expanded }">
      <ol class="steps">
        <li
          v-for="(item, index) in steps"
          :key="item.id"
          :data-state="index === step ? 'current' : editing || index < step ? 'done' : 'wait'"
        >
          <button type="button" :disabled="(!editing && index > step) || pending" @click="moveTo(index)">
            {{ item.label }}
          </button>
        </li>
      </ol>
      </div>

      <p
        v-if="formError"
        class="app-alert"
        :class="{ 'app-alert--warn': formErrorTone === 'warn' }"
        role="alert"
      >
        <AppIcon :icon="formErrorTone === 'warn' ? CloseWifi : Attention" size="sm" />
        <span>{{ formError }}</span>
      </p>

      <div ref="stageRef" class="wizard" :style="stageHeight ? { height: stageHeight } : undefined">
        <Transition :name="motion">
          <div
            :key="expanded ? 'all' : step"
            class="wizard__pane"
            :class="{ 'wizard__pane--wide': expanded }"
            :data-pane="expanded ? 'all' : 'step'"
          >
            <div v-if="expanded || step === 0" class="section">
              <div class="block-head">
                <h3 v-if="expanded" class="block-title">Клиент</h3>
                <button
                  v-if="editing && expanded"
                  type="button"
                  class="pen"
                  :data-on="sectionEdit === 'client'"
                  aria-label="Изменить клиента"
                  @click="toggleSection('client')"
                >
                  <AppIcon :icon="Write" size="sm" />
                </button>
              </div>
              <div class="fold" :data-open="!showSummary('client')">
                <div class="fold__clip">
                  <div class="fold__panel" :inert="!showSummary('client')">
                    <dl v-if="editing" class="facts">
                      <div v-for="fact in clientFacts" :key="fact[0]">
                        <dt>{{ fact[0] }}</dt>
                        <dd>{{ fact[1] }}</dd>
                      </div>
                    </dl>
                  </div>
                </div>
                <div class="fold__clip">
                  <div class="fold__panel" :inert="showSummary('client')">
              <AppTextField
                v-model="form.name"
                label="Название"
                name="name"
                required
                autocomplete="organization"
                placeholder="Отель Гранд"
                maxlength="255"
                :error="fieldErrors.name"
                @blur="blurField('name')"
                @update:model-value="editField('name')"
              />
              <AppTextField
                v-model="form.legalName"
                label="Юридическое название"
                name="legalName"
                autocomplete="organization"
                placeholder="ООО «Гранд Отель»"
                maxlength="255"
                :error="fieldErrors.legalName"
                @blur="blurField('legalName')"
                @update:model-value="editField('legalName')"
              />
              <AppTextField
                v-model="form.inn"
                label="ИНН"
                name="inn"
                inputmode="numeric"
                placeholder="10 или 12 цифр"
                maxlength="12"
                :error="fieldErrors.inn"
                @blur="blurField('inn')"
                @update:model-value="editField('inn')"
              />
              <AppTextField
                v-if="!editing"
                v-model="form.managerFullName"
                label="ФИО руководителя"
                name="managerFullName"
                required
                autocomplete="name"
                placeholder="Иванов Иван Иванович"
                maxlength="255"
                :error="fieldErrors.managerFullName"
                @blur="blurField('managerFullName')"
                @update:model-value="editField('managerFullName')"
              />
              <AppTextField
                v-model="form.contactEmail"
                label="Почта руководителя"
                name="contactEmail"
                type="email"
                inputmode="email"
                required
                autocomplete="email"
                placeholder="manager@company.ru"
                maxlength="255"
                :error="fieldErrors.contactEmail"
                @blur="blurField('contactEmail')"
                @update:model-value="editField('contactEmail')"
              >
                <template #leading>
                  <AppIcon :icon="Mail" size="md" />
                </template>
              </AppTextField>
              <p v-if="!editing" class="wizard__note span-2">На эту почту уйдёт приглашение.</p>
              <AppTextField
                v-model="form.contactPhone"
                label="Телефон"
                name="contactPhone"
                type="tel"
                inputmode="tel"
                autocomplete="tel"
                placeholder="+7 (999) 000-00-00"
                mask="phone"
                :error="fieldErrors.contactPhone"
                @blur="blurField('contactPhone')"
                @update:model-value="editField('contactPhone')"
              >
                <template #leading>
                  <AppIcon :icon="Phone" size="md" />
                </template>
              </AppTextField>
              <AppTextArea
                v-model="form.legalAddress"
                class="span-2"
                label="Юридический адрес"
                name="legalAddress"
                placeholder="Город, улица, дом"
                maxlength="500"
                :error="fieldErrors.legalAddress"
                @blur="blurField('legalAddress')"
                @update:model-value="editField('legalAddress')"
              />
              <AppSelect
                v-model="form.timezone"
                label="Часовой пояс"
                name="timezone"
                searchable
                :options="timezoneOptions"
                :error="fieldErrors.timezone"
                @blur="blurField('timezone')"
                @update:model-value="editField('timezone')"
              />
              <AppSwitch
                v-model="form.isActive"
                class="span-2"
                name="isActive"
                label="Клиент активен"
                hint="Без этого лицензия не выпустится."
              />
                  </div>
                </div>
              </div>
            </div>

            <div v-if="expanded || step === 1" class="section">
              <div class="block-head">
                <h3 v-if="expanded" class="block-title">Модель</h3>
                <button
                  v-if="editing && expanded"
                  type="button"
                  class="pen"
                  :data-on="sectionEdit === 'model'"
                  aria-label="Изменить модель"
                  @click="toggleSection('model')"
                >
                  <AppIcon :icon="Write" size="sm" />
                </button>
              </div>
              <div class="fold" :data-open="!showSummary('model')">
                <div class="fold__clip">
                  <div class="fold__panel" :inert="!showSummary('model')">
              <article v-if="editing" class="model-card model-card--quiet">
                <template v-if="selectedModel">
                  <span class="model-card__kicker">{{ selectedModel.architecture }}</span>
                  <strong>{{ selectedModel.name }}</strong>
                  <small>{{ selectedModel.purpose || 'Назначение не указано' }}</small>
                  <em :data-active="selectedModel.status === 'active'">{{ selectedModel.status === 'active' ? 'Активна' : 'Неактивна' }}</em>
                </template>
                <strong v-else>Модель не назначена</strong>
              </article>
                  </div>
                </div>
                <div class="fold__clip">
                  <div class="fold__panel" :inert="showSummary('model')">
              <div class="swap" :data-mode="modelMode">
                <div class="swap__clip">
                  <div class="swap__panel">
                    <p v-if="!models.length" class="swap__empty">Готовых моделей нет.</p>
                    <div class="model-list">
                      <button
                        v-for="model in models"
                        :key="model.id"
                        type="button"
                        class="model-card"
                        :data-on="modelMode === 'pick' && selectedModelId === model.id"
                        @click="chooseModel(model.id)"
                      >
                        <span class="model-card__kicker">{{ model.architecture }}</span>
                        <strong>{{ model.name }}</strong>
                        <small>{{ model.purpose || 'Назначение не указано' }}</small>
                        <em :data-active="model.status === 'active'">{{ model.status === 'active' ? 'Активна' : 'Неактивна' }}</em>
                      </button>
                    </div>
                    <button type="button" class="create-new" @click="startNew('model')">Создать новое</button>
                  </div>
                </div>
                <div class="swap__clip">
                  <div class="swap__panel swap__panel--fields">
                    <button type="button" class="create-new" @click="showCards('model')">Выбрать из карточек</button>
                <AppTextField
                  v-model="form.modelExternalId"
                  label="Внешний код"
                  name="modelExternalId"
                  required
                  placeholder="hodar-vision"
                  maxlength="100"
                  :error="fieldErrors.modelExternalId"
                  @blur="blurField('modelExternalId')"
                  @update:model-value="editField('modelExternalId')"
                />
                <AppTextField
                  v-model="form.modelName"
                  label="Название"
                  name="modelName"
                  required
                  placeholder="Hodar Vision"
                  maxlength="150"
                  :error="fieldErrors.modelName"
                  @blur="blurField('modelName')"
                  @update:model-value="editField('modelName')"
                />
                <AppTextField
                  v-model="form.modelArchitecture"
                  label="Тип модели"
                  name="modelArchitecture"
                  required
                  placeholder="vision"
                  maxlength="100"
                  :error="fieldErrors.modelArchitecture"
                  @blur="blurField('modelArchitecture')"
                  @update:model-value="editField('modelArchitecture')"
                />
                <AppTextField
                  v-model="form.modelPurpose"
                  label="Назначение"
                  name="modelPurpose"
                  placeholder="Контроль нарушений"
                  maxlength="255"
                  :error="fieldErrors.modelPurpose"
                  @blur="blurField('modelPurpose')"
                  @update:model-value="editField('modelPurpose')"
                />
                <AppTextArea
                  v-model="form.modelDescription"
                  class="span-2"
                  label="Описание"
                  name="modelDescription"
                  placeholder="Что умеет модель"
                  :error="fieldErrors.modelDescription"
                  @blur="blurField('modelDescription')"
                  @update:model-value="editField('modelDescription')"
                />
                <AppSwitch
                  v-model="form.modelActive"
                  class="span-2"
                  name="modelActive"
                  label="Модель активна"
                  hint="В тариф попадает только активная модель."
                />
                  </div>
                </div>
              </div>
                  </div>
                </div>
              </div>
            </div>

            <div v-if="expanded || step === 2" class="section">
              <div class="block-head">
                <h3 v-if="expanded" class="block-title">Тариф</h3>
                <button
                  v-if="editing && expanded"
                  type="button"
                  class="pen"
                  :data-on="sectionEdit === 'plan'"
                  aria-label="Изменить тариф"
                  @click="toggleSection('plan')"
                >
                  <AppIcon :icon="Write" size="sm" />
                </button>
              </div>
              <div class="fold" :data-open="!showSummary('plan')">
                <div class="fold__clip">
                  <div class="fold__panel" :inert="!showSummary('plan')">
              <article v-if="editing" class="plan-card plan-card--quiet">
                <template v-if="selectedPlan">
                  <span class="plan-card__price">{{ new Intl.NumberFormat('ru-RU').format(selectedPlan.price) }}<small>₽</small></span>
                  <strong>{{ selectedPlan.name }}</strong>
                  <span class="plan-card__metrics">
                    <span><b>{{ selectedPlan.maxVenues || 0 }}</b><small>заведений</small></span>
                    <span><b>{{ selectedPlan.maxEmployeesPerVenue || 0 }}</b><small>в заведении</small></span>
                    <span><b>{{ selectedPlan.durationDays }}</b><small>дней</small></span>
                  </span>
                </template>
                <strong v-else>Тариф не назначен</strong>
              </article>
                  </div>
                </div>
                <div class="fold__clip">
                  <div class="fold__panel" :inert="showSummary('plan')">
              <div class="swap" :data-mode="planMode">
                <div class="swap__clip">
                  <div class="swap__panel">
                    <p v-if="!plans.length" class="swap__empty">Готовых тарифов нет.</p>
                    <div class="plan-list">
                      <button
                        v-for="plan in plans"
                        :key="plan.id"
                        type="button"
                        class="plan-card"
                        :data-on="planMode === 'pick' && selectedPlanId === plan.id"
                        @click="choosePlan(plan.id)"
                      >
                        <span class="plan-card__price">{{ new Intl.NumberFormat('ru-RU').format(plan.price) }}<small>₽</small></span>
                        <strong>{{ plan.name }}</strong>
                        <span class="plan-card__metrics">
                          <span><b>{{ plan.maxVenues || 0 }}</b><small>заведений</small></span>
                          <span><b>{{ plan.maxEmployeesPerVenue || 0 }}</b><small>в заведении</small></span>
                          <span><b>{{ plan.durationDays }}</b><small>дней</small></span>
                        </span>
                      </button>
                    </div>
                    <button type="button" class="create-new" @click="startNew('plan')">Создать новое</button>
                  </div>
                </div>
                <div class="swap__clip">
                  <div class="swap__panel swap__panel--fields">
                    <button type="button" class="create-new" @click="showCards('plan')">Выбрать из карточек</button>
              <AppTextField
                v-model="form.planName"
                label="Название"
                name="planName"
                required
                placeholder="Базовый"
                maxlength="150"
                :error="fieldErrors.planName"
                @blur="blurField('planName')"
                @update:model-value="editField('planName')"
              />
              <AppTextArea
                v-model="form.planDescription"
                class="span-2"
                label="Описание"
                name="planDescription"
                placeholder="Что входит в тариф"
                :error="fieldErrors.planDescription"
                @blur="blurField('planDescription')"
                @update:model-value="editField('planDescription')"
              />
              <AppTextField
                v-model="form.maxVenues"
                label="Заведений"
                name="maxVenues"
                required
                inputmode="numeric"
                mask="grouped"
                placeholder="1"
                :error="fieldErrors.maxVenues"
                @blur="blurField('maxVenues')"
                @update:model-value="editField('maxVenues')"
              />
              <AppTextField
                v-model="form.maxEmployeesPerVenue"
                label="Сотрудников в заведении"
                name="maxEmployeesPerVenue"
                required
                inputmode="numeric"
                mask="grouped"
                placeholder="20"
                :error="fieldErrors.maxEmployeesPerVenue"
                @blur="blurField('maxEmployeesPerVenue')"
                @update:model-value="editField('maxEmployeesPerVenue')"
              />
              <AppTextField
                v-model="form.price"
                label="Цена, ₽"
                name="price"
                required
                inputmode="numeric"
                mask="grouped"
                placeholder="0"
                :error="fieldErrors.price"
                @blur="blurField('price')"
                @update:model-value="editField('price')"
              />
              <div class="entry-choice">
                <button type="button" :data-on="planEntry === 'days'" @click="planEntry = 'days'">В днях</button>
                <button type="button" :data-on="planEntry === 'date'" @click="planEntry = 'date'">Через календарь</button>
              </div>
              <AppTextField
                v-if="planEntry === 'days'"
                v-model="form.durationDays"
                label="Срок, дней"
                name="durationDays"
                required
                inputmode="numeric"
                mask="grouped"
                placeholder="30"
                :error="fieldErrors.durationDays"
                @blur="blurField('durationDays')"
                @update:model-value="editField('durationDays'); syncEndFromDays()"
              />
              <AppDateField
                v-else
                v-model="form.planEndsOn"
                label="Окончание тарифа"
                name="planEndsOn"
                placeholder="Дата окончания"
                @update:model-value="syncDaysFromEnd()"
              />
              <AppSwitch
                v-model="form.planActive"
                class="span-2"
                name="planActive"
                label="Тариф активен"
                hint="По неактивному тарифу лицензия не выпускается."
              />
                  </div>
                </div>
              </div>
                  </div>
                </div>
              </div>
            </div>

            <div v-if="expanded || step === 3" class="section">
              <div class="block-head">
                <h3 v-if="expanded" class="block-title">Лицензия</h3>
                <button
                  v-if="editing && expanded"
                  type="button"
                  class="pen"
                  :data-on="sectionEdit === 'license'"
                  aria-label="Изменить лицензию"
                  @click="toggleSection('license')"
                >
                  <AppIcon :icon="Write" size="sm" />
                </button>
              </div>
              <div class="fold" :data-open="!showSummary('license')">
                <div class="fold__clip">
                  <div class="fold__panel" :inert="!showSummary('license')">
                    <article v-if="editing" class="license-card license-card--quiet">
                      <template v-if="ownLicense">
                        <span class="license-card__status">{{ licenseStatus(ownLicense.status) }}</span>
                        <strong>{{ ownLicense.licenseNumber }}</strong>
                        <span class="license-card__dates">
                          <span><small>С</small>{{ dayLabel(ownLicense.startsAt) }}</span>
                          <span><small>До</small>{{ dayLabel(ownLicense.expiresAt) }}</span>
                        </span>
                        <span class="license-card__meta">
                          <em>{{ ownLicense.licensePlan?.name }}</em>
                          <em>{{ ownLicense.customer?.name }}</em>
                        </span>
                      </template>
                      <strong v-else>Лицензия ещё не выпущена</strong>
                    </article>
                  </div>
                </div>
                <div class="fold__clip">
                  <div class="fold__panel" :inert="showSummary('license')">
                    <div v-if="editing && ownLicense" class="license-edit">
                      <AppSwitch
                        v-model="form.licenseSameAsPlan"
                        name="licenseSameAsPlan"
                        label="Дата лицензии такая же, как у тарифа"
                      />
                      <AppDateField
                        :model-value="form.licenseSameAsPlan ? tariffEnd : form.licenseEndsOn"
                        label="Окончание лицензии"
                        name="licenseEndsOn"
                        placeholder="Дата окончания"
                        :min="tariffEnd"
                        :disabled="form.licenseSameAsPlan"
                        @update:model-value="form.licenseEndsOn = $event"
                      />
                      <p class="wizard__note">Новая дата выпускает следующую лицензию. Если текущая ещё действует, она приостановится, чтобы сроки не пересеклись.</p>
                      <AppButton
                        v-if="licenseMove"
                        variant="white"
                        type="button"
                        block
                        :disabled="pending"
                        :loading="pending"
                        @click="runLicenseMove"
                      >
                        {{ licenseMove }}
                      </AppButton>
                      <p v-if="ownLicense.status === 'issued' && !licenseExpired" class="wizard__note">Приостановленную лицензию можно включить снова, пока срок не истёк.</p>
                      <p v-else-if="ownLicense.status === 'revoked'" class="wizard__note">Эту лицензию отозвали. Вернуть её нельзя.</p>
                      <p v-else-if="licenseExpired && ownLicense.status === 'suspended'" class="wizard__note">Срок истёк, возобновить нельзя.</p>
                    </div>
                    <div v-else class="license-form">
                      <AppSwitch
                        v-model="form.licenseSameAsPlan"
                        class="span-2"
                        name="licenseSameAsPlan"
                        label="Дата лицензии такая же, как у тарифа"
                      />
                      <AppDateField
                        :model-value="form.licenseSameAsPlan ? tariffEnd : form.licenseEndsOn"
                        label="Окончание лицензии"
                        name="licenseEndsOn"
                        placeholder="Дата окончания"
                        :min="tariffEnd"
                        :disabled="form.licenseSameAsPlan"
                        @update:model-value="form.licenseEndsOn = $event"
                      />
                      <AppTextField
                        v-model="form.issuerServiceRef"
                        label="Внешний номер"
                        name="issuerServiceRef"
                        placeholder="Необязательно"
                        maxlength="128"
                        :error="fieldErrors.issuerServiceRef"
                        @blur="blurField('issuerServiceRef')"
                        @update:model-value="editField('issuerServiceRef')"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div v-if="editing && (expanded || step === 4)" class="section">
              <h3 v-if="expanded" class="block-title">Активность организации</h3>
              <p v-if="activityError" class="swap__empty">{{ activityError }}</p>
              <p v-else-if="activity && !activity.provisioned" class="swap__empty">Пространство организации ещё не создано.</p>
              <div v-else-if="activity" class="activity">
                <div class="activity__lead">
                  <span class="activity__status" :data-active="activity.accountActive">
                    {{ activity.accountActive ? 'Активен' : 'Ждёт активации' }}
                  </span>
                  <strong>{{ activity.managerName || 'Руководитель не назначен' }}</strong>
                  <span v-if="activity.managerEmail" class="activity__mail">{{ activity.managerEmail }}</span>
                </div>
                <dl>
                  <div>
                    <dt>Организация</dt>
                    <dd :data-tone="activity.organizationActive ? 'on' : 'off'">
                      {{ activity.organizationActive ? 'Включена' : 'Выключена' }}
                    </dd>
                  </div>
                  <div>
                    <dt>Активация</dt>
                    <dd>{{ activity.activatedAt ? activityWhen(activity.activatedAt) : 'Ещё не активировал' }}</dd>
                  </div>
                  <div>
                    <dt>Последний вход</dt>
                    <dd>{{ activity.lastLoginAt ? activityWhen(activity.lastLoginAt) : 'Не входил' }}</dd>
                  </div>
                  <div>
                    <dt>Заведения</dt>
                    <dd>{{ activity.venuesActive }}<small> / {{ activity.venuesTotal }}</small></dd>
                  </div>
                  <div>
                    <dt>Сотрудники</dt>
                    <dd>{{ activity.employeesActive }}<small> / {{ activity.employeesTotal }}</small></dd>
                  </div>
                  <div>
                    <dt>Нарушения</dt>
                    <dd :data-tone="activity.violationsTotal ? 'alert' : undefined">{{ activity.violationsTotal }}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </Transition>
      </div>
    </form>
    <template #footer>
      <div class="wizard-actions">
        <AppButton
          variant="white"
          type="button"
          :disabled="pending"
          @click="expanded || step === 0 ? (open = false) : goBack(step - 1)"
        >
          {{ expanded || step === 0 ? 'Отмена' : 'Назад' }}
        </AppButton>
        <AppButton type="button" :loading="pending" :disabled="pending" @click="onPrimary">
          {{ pending ? pendingLabel : expanded || step === steps.length - 1 ? (editing ? 'Сохранить' : 'Создать') : 'Далее' }}
        </AppButton>
      </div>
    </template>
  </AppDrawer>
</template>

<style lang="scss" scoped>
.wizard-form {
  display: grid;
  gap: 16px;
}

.steps {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.steps button {
  width: 100%;
  padding: 8px 6px;
  border: 1px solid var(--white-70);
  border-radius: 999px;
  background: var(--white-100);
  color: var(--black-60);
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 600;
}

.steps [data-state='current'] button {
  border-color: var(--violet);
  background: var(--violet);
  color: var(--white-100);
}

.steps [data-state='done'] button {
  border-color: var(--violet-light);
  color: var(--violet);
  cursor: pointer;
}

.steps [data-state='wait'] button,
.steps button:disabled {
  cursor: default;
}

.steps-clip {
  display: grid;
  grid-template-rows: 1fr;
  opacity: 1;
  transition:
    grid-template-rows 0.45s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.35s cubic-bezier(0.4, 0, 0.2, 1);

  &--hidden {
    grid-template-rows: 0fr;
    opacity: 0;
  }
}

.steps-clip .steps {
  min-height: 0;
  overflow: hidden;
}

.wizard {
  display: grid;
  overflow: hidden;
  transition: height 0.6s cubic-bezier(0.4, 0, 0.2, 1);
}

.block-title {
  margin-top: 8px;
  color: var(--black-100);
  font-family: var(--font-heading);
  font-size: 18px;
  font-weight: 600;
}

.swap {
  display: grid;
  grid-template-rows: 1fr 0fr;
  transition: grid-template-rows 0.5s cubic-bezier(0.4, 0, 0.2, 1);

  &[data-mode='new'] {
    grid-template-rows: 0fr 1fr;
  }
}

.swap__clip {
  min-height: 0;
  overflow: hidden;
}

.swap__panel {
  display: grid;
  gap: 12px;
  align-content: start;
  transition: opacity 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}

.swap[data-mode='pick'] .swap__clip:last-child .swap__panel,
.swap[data-mode='new'] .swap__clip:first-child .swap__panel {
  opacity: 0;
  pointer-events: none;
}

.fold {
  display: grid;
  grid-template-rows: 1fr 0fr;
  transition: grid-template-rows 0.5s cubic-bezier(0.4, 0, 0.2, 1);

  &[data-open='true'] {
    grid-template-rows: 0fr 1fr;
  }
}

.fold__clip {
  min-height: 0;
  overflow: hidden;
}

.fold__panel {
  display: grid;
  gap: 16px;
  align-content: start;
  transition: opacity 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}

.fold:not([data-open='true']) .fold__clip:last-child .fold__panel,
.fold[data-open='true'] .fold__clip:first-child .fold__panel {
  opacity: 0;
  pointer-events: none;
}

.license-edit {
  display: grid;
  gap: 16px;
}

.swap__empty {
  color: var(--black-60);
  font-size: 14px;
}

.model-list,
.plan-list,
.license-list {
  display: grid;
  gap: 10px;
}

.model-card,
.plan-card,
.license-card,
.create-new {
  width: 100%;
  border: 1px solid var(--white-70);
  border-radius: var(--radius-md);
  background: var(--white-100);
  color: var(--black-100);
  text-align: left;
}

.model-card,
.plan-card,
.license-card {
  &[data-on='true'] {
    border-color: var(--violet);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--violet) 18%, transparent);
  }
}

.model-card {
  display: grid;
  gap: 6px;
  padding: 16px 16px 14px 18px;
  border-left: 4px solid var(--violet-light);

  &[data-on='true'] {
    border-left-color: var(--violet);
  }

  strong {
    font-family: var(--font-heading);
    font-size: 18px;
    font-weight: 600;
  }

  small {
    color: var(--black-70);
    font-size: 13px;
    line-height: 18px;
  }
}

.model-card__kicker {
  color: var(--violet);
  font-family: var(--font-heading);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.model-card em {
  justify-self: start;
  margin-top: 4px;
  padding: 4px 8px;
  border-radius: 999px;
  background: var(--white-80);
  color: var(--black-70);
  font-family: var(--font-heading);
  font-size: 12px;
  font-style: normal;
  font-weight: 600;

  &[data-active='true'] {
    background: color-mix(in srgb, var(--green) 16%, var(--white-100));
    color: var(--green);
  }
}

.plan-card {
  display: grid;
  gap: 12px;
  padding: 16px;
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--violet) 8%, var(--white-100)), var(--white-100) 42%);

  strong {
    font-family: var(--font-heading);
    font-size: 16px;
    font-weight: 600;
  }
}

.plan-card__price {
  color: var(--violet);
  font-family: var(--font-heading);
  font-size: 32px;
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1;

  small {
    margin-left: 4px;
    color: var(--violet-light);
    font-size: 16px;
  }
}

.plan-card__metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;

  span {
    display: grid;
    gap: 2px;
    padding-top: 8px;
    border-top: 1px solid var(--white-70);
  }

  b {
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 16px;
  }

  small {
    color: var(--black-60);
    font-size: 11px;
  }
}

.license-card {
  display: grid;
  gap: 10px;
  padding: 16px;
}

.license-card__status {
  justify-self: start;
  padding: 4px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--violet) 12%, var(--white-100));
  color: var(--violet);
  font-family: var(--font-heading);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.license-card strong {
  color: var(--black-100);
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.02em;
  word-break: break-all;
}

.license-card__dates {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;

  span {
    display: grid;
    gap: 2px;
    padding: 8px 10px;
    border-radius: 10px;
    background: var(--white-90);
  }

  small {
    color: var(--black-60);
    font-family: var(--font-heading);
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
}

.license-card__meta {
  display: flex;
  justify-content: space-between;
  gap: 12px;

  em {
    color: var(--black-70);
    font-size: 13px;
    font-style: normal;
  }
}

.create-new {
  padding: 12px 16px;
  border-style: dashed;
  color: var(--violet);
  font-family: var(--font-heading);
  font-size: 14px;
  font-weight: 600;
}

.pen {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  margin-left: auto;
  padding: 0;
  border: 1px solid var(--white-70);
  border-radius: 50%;
  background: var(--white-100);
  color: var(--black-70);

  &[data-on='true'] {
    border-color: var(--violet);
    color: var(--violet);
  }

  &--head {
    width: 40px;
    height: 40px;
    margin-left: 0;
  }
}

.block-head {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 36px;
}

.facts {
  display: grid;
  gap: 10px;
  margin: 0;

  div {
    display: grid;
    gap: 4px;
    padding: 14px 16px;
    border: 1px solid var(--white-70);
    border-radius: 16px;
    background: var(--white-100);
  }

  dt {
    color: var(--black-60);
    font-size: 12px;
  }

  dd {
    margin: 0;
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 16px;
    font-weight: 600;
  }
}

.entry-choice {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;

  button {
    width: 100%;
    padding: 8px 12px;
    border: 1px solid var(--white-70);
    border-radius: 999px;
    background: var(--white-100);
    color: var(--black-60);
    font-family: var(--font-heading);
    font-size: 13px;
    font-weight: 600;

    &[data-on='true'] {
      border-color: var(--violet);
      background: var(--violet);
      color: var(--white-100);
    }
  }
}

.license-form {
  display: grid;
  gap: 16px;
}

.model-card--quiet,
.plan-card--quiet,
.license-card--quiet {
  cursor: default;
}

.activity {
  display: grid;
  gap: 16px;
  padding: 16px;
  border: 1px solid var(--white-70);
  border-radius: var(--radius-lg);
  background: var(--white-100);
}

.activity__lead {
  display: grid;
  gap: 4px;

  strong {
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 18px;
    font-weight: 600;
  }

}

.activity__mail {
  color: var(--black-60);
  font-size: 14px;
}

.activity__status {
  justify-self: start;
  margin-bottom: 6px;
  padding: 4px 10px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: var(--white-80);
  color: var(--black-70);
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 600;

  &[data-active='true'] {
    border-color: var(--green);
    background: var(--white-100);
    color: var(--green);
  }
}

.activity dl {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 24px;
  margin: 0;
  border-top: 1px solid var(--white-80);
}

.activity dl div {
  display: grid;
  gap: 4px;
  padding: 12px 0;
  border-bottom: 1px solid var(--white-80);
}

.activity dt {
  color: var(--black-60);
  font-size: 13px;
}

.activity dd {
  margin: 0;
  color: var(--black-100);
  font-family: var(--font-heading);
  font-size: 15px;
  font-weight: 600;

  small {
    color: var(--black-60);
    font-weight: 500;
  }

  &[data-tone='on'] {
    color: var(--green);
  }

  &[data-tone='off'] {
    color: var(--black-70);
  }

  &[data-tone='alert'] {
    color: var(--red);
  }
}

.wizard__pane {
  display: grid;
  grid-area: 1 / 1;
  align-self: start;
  gap: 16px;
  min-width: 0;
}

.wizard__pane--wide {
  row-gap: 28px;
}

.wizard__pane--wide .section {
  grid-template-columns: 1fr 1fr;
  column-gap: 20px;
}

.wizard__pane--wide .section > .block-title,
.wizard__pane--wide .section > .block-head,
.wizard__pane--wide .section > .fold,
.wizard__pane--wide .section > .activity {
  grid-column: 1 / -1;
}

.wizard__pane--wide .fold__panel {
  grid-template-columns: 1fr 1fr;
  column-gap: 20px;
}

.wizard__pane--wide .fold__panel > .facts,
.wizard__pane--wide .fold__panel > .swap,
.wizard__pane--wide .fold__panel > .license-form,
.wizard__pane--wide .fold__panel > .license-edit,
.wizard__pane--wide .fold__panel > .model-card,
.wizard__pane--wide .fold__panel > .plan-card,
.wizard__pane--wide .fold__panel > .license-card,
.wizard__pane--wide .fold__panel > .span-2,
.wizard__pane--wide .fold__panel > .wizard__note {
  grid-column: 1 / -1;
}

.wizard__pane--wide .facts {
  grid-template-columns: 1fr 1fr;
}

.wizard__pane--wide .model-list,
.wizard__pane--wide .plan-list,
.wizard__pane--wide .license-list,
.wizard__pane--wide .swap__panel--fields {
  grid-template-columns: 1fr 1fr;
}

.wizard__pane--wide .activity dl {
  grid-template-columns: repeat(3, 1fr);
}

.wizard__pane--wide .swap__panel--fields > .create-new,
.wizard__pane--wide .swap__panel--fields > .span-2,
.wizard__pane--wide .swap__panel--fields > .entry-choice,
.wizard__pane--wide .swap__panel--fields > .app-date {
  grid-column: 1 / -1;
}

.section {
  display: grid;
  gap: 16px;
  align-content: start;
  min-width: 0;
}

.reveal-enter-active,
.reveal-leave-active {
  transition:
    opacity 0.55s cubic-bezier(0.4, 0, 0.2, 1),
    transform 0.55s cubic-bezier(0.4, 0, 0.2, 1);
}

.reveal-enter-from,
.reveal-leave-to {
  opacity: 0;
  transform: translateY(12px);
}

.wizard__note {
  margin-top: -8px;
  color: var(--black-60);
  font-size: 13px;
  line-height: 18px;
}

.wizard-actions {
  display: flex;
  gap: 12px;
  width: 100%;

  :deep(.app-button) {
    flex: 1;
  }
}

.step-next-enter-active,
.step-next-leave-active,
.step-back-enter-active,
.step-back-leave-active {
  transition:
    transform 0.48s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.48s cubic-bezier(0.4, 0, 0.2, 1);
}

.step-next-enter-from,
.step-back-leave-to {
  transform: translateX(36px);
  opacity: 0;
}

.step-next-leave-to,
.step-back-enter-from {
  transform: translateX(-36px);
  opacity: 0;
}

@media (max-width: 720px) {
  .wizard__pane--wide .section,
  .wizard__pane--wide .swap__panel--fields,
  .wizard__pane--wide .model-list,
  .wizard__pane--wide .plan-list,
  .wizard__pane--wide .license-list,
  .wizard__pane--wide .facts,
  .wizard__pane--wide .fold__panel,
  .activity dl,
  .wizard__pane--wide .activity dl {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .wizard,
  .swap,
  .swap__panel,
  .fold,
  .fold__panel,
  .steps-clip,
  .step-next-enter-active,
  .step-next-leave-active,
  .step-back-enter-active,
  .step-back-leave-active,
  .reveal-enter-active,
  .reveal-leave-active {
    transition: none;
  }
}
</style>
