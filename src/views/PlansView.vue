<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { Attention, CloseWifi, Plus, Write } from '@icon-park/vue-next'
import {
  allowPlanModel,
  createLicensePlan,
  listCatalogModels,
  listLicensePlans,
  updatePlanLimits,
  type CatalogModel,
  type LicensePlan,
} from '@/api/customers'
import { formatGrouped, numericDigits } from '@/format-number'
import { isUnreachable, NETWORK_MESSAGE } from '@/api/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDrawer from '@/components/ui/AppDrawer.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import AppSwitch from '@/components/ui/AppSwitch.vue'
import AppTextArea from '@/components/ui/AppTextArea.vue'
import AppTextField from '@/components/ui/AppTextField.vue'

const plans = ref<LicensePlan[]>([])
const models = ref<CatalogModel[]>([])
const loading = ref(true)
const loadError = ref('')
const open = ref(false)
const selected = ref<LicensePlan | null>(null)
const editing = ref(false)
const pending = ref(false)
const formError = ref('')
const fieldErrors = reactive<Record<string, string>>({})
const form = reactive({
  name: '',
  description: '',
  maxVenues: '1',
  maxEmployeesPerVenue: '20',
  price: '0',
  durationDays: '30',
  active: true,
  modelId: '',
})

const modelOptions = computed(() => models.value.map((model) => ({ value: model.id, label: model.name })))

function money(value: number) {
  return new Intl.NumberFormat('ru-RU').format(value)
}

function attachedModels(plan: LicensePlan) {
  return (plan.models ?? [])
    .map((item) => models.value.find((model) => model.id === item.modelCatalogItem?.id)?.name)
    .filter((name): name is string => Boolean(name))
}

function resetForm() {
  form.name = ''
  form.description = ''
  form.maxVenues = '1'
  form.maxEmployeesPerVenue = '20'
  form.price = '0'
  form.durationDays = '30'
  form.active = true
  form.modelId = ''
  formError.value = ''
  Object.keys(fieldErrors).forEach((key) => delete fieldErrors[key])
}

function fill(plan: LicensePlan) {
  form.name = plan.name
  form.description = plan.description ?? ''
  form.maxVenues = formatGrouped(String(plan.maxVenues || 0))
  form.maxEmployeesPerVenue = formatGrouped(String(plan.maxEmployeesPerVenue || 0))
  form.price = formatGrouped(String(plan.price))
  form.durationDays = formatGrouped(String(plan.durationDays))
  form.active = plan.isActive
  form.modelId = ''
}

function openCreate() {
  selected.value = null
  editing.value = true
  resetForm()
  open.value = true
}

function openPlan(plan: LicensePlan) {
  selected.value = plan
  editing.value = false
  fill(plan)
  formError.value = ''
  open.value = true
}

function validate() {
  if (selected.value) {
    fieldErrors.maxVenues = Number(numericDigits(form.maxVenues)) >= 1 ? '' : 'Нужно хотя бы одно заведение.'
    fieldErrors.maxEmployeesPerVenue = Number(numericDigits(form.maxEmployeesPerVenue)) >= 1 ? '' : 'Нужен хотя бы один сотрудник.'
    return !fieldErrors.maxVenues && !fieldErrors.maxEmployeesPerVenue
  }
  fieldErrors.name = form.name.trim() ? '' : 'Укажите название.'
  fieldErrors.maxVenues = Number(numericDigits(form.maxVenues)) >= 1 ? '' : 'Нужно хотя бы одно заведение.'
  fieldErrors.maxEmployeesPerVenue = Number(numericDigits(form.maxEmployeesPerVenue)) >= 1 ? '' : 'Нужен хотя бы один сотрудник.'
  fieldErrors.durationDays = Number(numericDigits(form.durationDays)) >= 1 ? '' : 'Укажите срок в днях.'
  return !fieldErrors.name && !fieldErrors.maxVenues && !fieldErrors.maxEmployeesPerVenue && !fieldErrors.durationDays
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const [planList, modelList] = await Promise.all([listLicensePlans(), listCatalogModels()])
    plans.value = planList
    models.value = modelList
  } catch (error) {
    loadError.value = isUnreachable(error) ? NETWORK_MESSAGE : 'Не удалось загрузить тарифы.'
  } finally {
    loading.value = false
  }
}

async function save() {
  formError.value = ''
  if (!validate()) return
  pending.value = true
  try {
    if (selected.value) {
      await updatePlanLimits(selected.value.id, {
        maxVenues: Number(numericDigits(form.maxVenues)),
        maxEmployeesPerVenue: Number(numericDigits(form.maxEmployeesPerVenue)),
      })
      const already = selected.value.models?.some((item) => item.modelCatalogItem?.id === form.modelId)
      if (form.modelId && !already) await allowPlanModel(selected.value.id, form.modelId)
    } else {
      const plan = await createLicensePlan({
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        maxVenues: Number(numericDigits(form.maxVenues)),
        maxEmployeesPerVenue: Number(numericDigits(form.maxEmployeesPerVenue)),
        price: Number(numericDigits(form.price) || '0'),
        currency: 'RUB',
        durationDays: Number(numericDigits(form.durationDays)),
        isActive: form.active,
      })
      if (form.modelId) await allowPlanModel(plan.id, form.modelId)
    }
    open.value = false
    await load()
  } catch (error) {
    formError.value = isUnreachable(error) ? NETWORK_MESSAGE : 'Не удалось сохранить тариф.'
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
        <p class="catalog__kicker">Каталог</p>
        <h1>Тарифы</h1>
      </div>
      <AppButton @click="openCreate">
        <AppIcon :icon="Plus" size="sm" />
        Добавить тариф
      </AppButton>
    </header>

    <div class="catalog__sheet">
      <p v-if="loading" class="catalog__state">Загружаем тарифы…</p>
      <p v-else-if="loadError" class="app-alert" :class="{ 'app-alert--warn': loadError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="loadError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ loadError }}</span>
      </p>
      <p v-else-if="!plans.length" class="catalog__state">Тарифов пока нет. Добавьте первый.</p>
      <table v-else>
        <thead>
          <tr>
            <th>Название</th>
            <th>Цена</th>
            <th>Заведения</th>
            <th>Сотрудники</th>
            <th>Срок</th>
            <th>Статус</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="plan in plans" :key="plan.id" class="catalog__row" @click="openPlan(plan)">
            <td>
              <strong>{{ plan.name }}</strong>
              <span v-if="attachedModels(plan).length" class="catalog__meta">{{ attachedModels(plan).join(', ') }}</span>
            </td>
            <td>{{ money(plan.price) }} ₽</td>
            <td>{{ plan.maxVenues || 0 }}</td>
            <td>{{ plan.maxEmployeesPerVenue || 0 }}</td>
            <td>{{ plan.durationDays }} дн.</td>
            <td>
              <span class="catalog__status" :data-on="plan.isActive">{{ plan.isActive ? 'Активен' : 'Неактивен' }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppDrawer :open="open" :title="selected ? 'Тариф' : 'Новый тариф'" @close="open = false">
      <template v-if="selected" #tools>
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
            <span>{{ money(selected.price) }} ₽</span>
            <strong>{{ selected.name }}</strong>
            <small>{{ selected.maxVenues || 0 }} заведений · {{ selected.maxEmployeesPerVenue || 0 }} сотрудников · {{ selected.durationDays }} дней</small>
            <em :data-on="selected.isActive">{{ selected.isActive ? 'Активен' : 'Неактивен' }}</em>
            <small v-if="attachedModels(selected).length">{{ attachedModels(selected).join(', ') }}</small>
          </article>
        </div>
        <div class="entity-fold__clip">
          <form class="entity-fields" novalidate @submit.prevent="save">
            <template v-if="!selected">
              <AppTextField v-model="form.name" label="Название" name="planName" required :error="fieldErrors.name" @blur="validate()" />
              <AppTextArea v-model="form.description" label="Описание" name="planDescription" />
              <AppTextField v-model="form.price" label="Цена, ₽" name="price" mask="grouped" inputmode="numeric" />
              <AppTextField v-model="form.durationDays" label="Срок, дней" name="durationDays" required mask="grouped" inputmode="numeric" :error="fieldErrors.durationDays" @blur="validate()" />
              <AppSwitch v-model="form.active" name="planActive" label="Тариф активен" hint="По неактивному тарифу лицензия не выпускается." />
            </template>
            <p v-else class="entity-note">Название, цена и срок у уже созданного тарифа не меняются. Можно обновить лимиты и подключить модель.</p>
            <AppTextField v-model="form.maxVenues" label="Заведений" name="maxVenues" required mask="grouped" inputmode="numeric" :error="fieldErrors.maxVenues" @blur="validate()" />
            <AppTextField v-model="form.maxEmployeesPerVenue" label="Сотрудников в заведении" name="maxEmployees" required mask="grouped" inputmode="numeric" :error="fieldErrors.maxEmployeesPerVenue" @blur="validate()" />
            <AppSelect v-model="form.modelId" label="Модель" name="planModel" :options="modelOptions" placeholder="Не подключать" />
          </form>
        </div>
      </div>
      <template #footer>
        <div class="entity-actions">
          <AppButton variant="white" type="button" :disabled="pending" @click="open = false">Отмена</AppButton>
          <AppButton type="button" :loading="pending" :disabled="pending || (!editing && Boolean(selected))" @click="save">
            {{ pending ? 'Сохраняем…' : selected ? 'Сохранить' : 'Создать' }}
          </AppButton>
        </div>
      </template>
    </AppDrawer>
  </section>
</template>
