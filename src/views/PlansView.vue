<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { Cube } from '@icon-park/vue-next'
import AppDetailState from '@/components/ui/AppDetailState.vue'
import { platform, platformError, type Plan, type PlanModel } from '@/api/platform'
import AdminList from '@/components/admin/AdminList.vue'
import AdminStatus from '@/components/admin/AdminStatus.vue'
import { useAdminList } from '@/components/admin/useAdminList'
import { integer, numberRule, optional, useAdminValidation, uuidPattern } from '@/components/admin/validation'
import { AppButton, AppDrawer, AppIcon, AppSwitch, AppTextArea, AppTextField } from '@/components/ui'

const route = useRoute()
const list = useAdminList(platform.plans, item => item.name)
onMounted(() => {
  if (typeof route.query.plan === 'string' && uuidPattern.test(route.query.plan)) void open(route.query.plan)
})
const { byId, rows, loading, error: listError } = list
const columns = [
  { label: 'Тариф' }, { label: 'Цена', numeric: true }, { label: 'Срок', numeric: true },
  { label: 'Заведения', numeric: true }, { label: 'Сотрудников на заведение', numeric: true }, { label: 'Статус' },
]

const initial = {
  name: '', description: '', price: '', currency: 'RUB', durationDays: '',
  maxVenues: '', maxEmployeesPerVenue: '', maxCameras: '', videoRetentionDays: '',
}
const form = reactive({ ...initial })
const active = ref(true)
const validation = useAdminValidation(form)
validation.rules.set('name', value => value ? '' : 'Укажите название тарифа.')
validation.rules.set('price', numberRule(0))
for (const key of ['durationDays', 'maxVenues', 'maxEmployeesPerVenue'] as const) {
  validation.rules.set(key, numberRule(1))
}
for (const key of ['maxCameras', 'videoRetentionDays'] as const) {
  validation.rules.set(key, numberRule(1, false))
}
const limitsFields = [
  { key: 'maxVenues', label: 'Заведения' },
  { key: 'maxEmployeesPerVenue', label: 'Сотрудников на заведение' },
] as const
const otherNumbers = [
  { key: 'maxCameras', label: 'Камеры' },
  { key: 'videoRetentionDays', label: 'Хранение видео, дней' },
] as const
const limits = reactive({ maxVenues: '', maxEmployeesPerVenue: '' })
const limitsValidation = useAdminValidation(limits)
for (const field of limitsFields) limitsValidation.rules.set(field.key, numberRule(1))
const modelForm = reactive({ uuid: '' })
const modelValidation = useAdminValidation(modelForm)
modelValidation.rules.set('uuid', value => uuidPattern.test(value) ? '' : 'Введите корректный UUID модели.')

const mode = ref<'create' | 'detail' | null>(null)
const plan = ref<Plan>()
const models = ref<PlanModel[]>([])
const pending = ref(false)
const detailLoading = ref(false)
const editing = ref(false)
const error = ref('')
const notice = ref('')
let detailRequest = 0
const quantity = new Intl.NumberFormat('ru-RU')

function money(item?: Plan) {
  if (!item) return '—'
  return quantity.format(item.price) + ' ' + (item.currency === 'RUB' ? '₽' : item.currency)
}

function start() {
  detailRequest++
  Object.assign(form, initial)
  validation.reset()
  active.value = true
  error.value = ''
  mode.value = 'create'
}

async function open(id: string) {
  const request = ++detailRequest
  plan.value = byId.value.get(id)
  models.value = []
  editing.value = false
  error.value = ''
  notice.value = ''
  modelForm.uuid = ''
  modelValidation.reset()
  mode.value = 'detail'
  detailLoading.value = true
  try {
    const [current, attached] = await Promise.all([platform.plan(id), platform.models(id)])
    if (request !== detailRequest) return
    plan.value = current
    models.value = attached
  } catch (issue) {
    if (request === detailRequest) error.value = platformError(issue, 'Не удалось загрузить тариф и его модели.')
  } finally {
    if (request === detailRequest) detailLoading.value = false
  }
}

function close() {
  if (pending.value) return
  detailRequest++
  mode.value = null
}

async function run(action: () => Promise<void>, fallback: string) {
  if (pending.value) return
  error.value = ''
  notice.value = ''
  pending.value = true
  try {
    await action()
  } catch (issue) {
    error.value = platformError(issue, fallback)
  } finally {
    pending.value = false
  }
}

function create() {
  if (!validation.valid()) return
  return run(async () => {
    const result = await platform.createPlan({
      name: form.name.trim(), description: optional(form.description), price: integer(form.price),
      currency: optional(form.currency.toUpperCase()), durationDays: integer(form.durationDays),
      maxVenues: integer(form.maxVenues), maxEmployeesPerVenue: integer(form.maxEmployeesPerVenue),
      maxCameras: form.maxCameras ? integer(form.maxCameras) : undefined,
      videoRetentionDays: form.videoRetentionDays ? integer(form.videoRetentionDays) : undefined,
      isActive: active.value,
    })
    list.store(result)
    void open(result.id)
  }, 'Не удалось создать тариф. Проверьте поля.')
}

function editLimits() {
  if (!plan.value) return
  limits.maxVenues = plan.value.maxVenues == null ? '' : String(plan.value.maxVenues)
  limits.maxEmployeesPerVenue = plan.value.maxEmployeesPerVenue == null ? '' : String(plan.value.maxEmployeesPerVenue)
  limitsValidation.reset()
  editing.value = true
}

function saveLimits() {
  const id = plan.value?.id
  if (!id || !limitsValidation.valid()) return
  return run(async () => {
    const result = await platform.updateLimits(id, {
      maxVenues: integer(limits.maxVenues), maxEmployeesPerVenue: integer(limits.maxEmployeesPerVenue),
    })
    plan.value = result
    list.store(result)
    editing.value = false
    notice.value = 'Лимиты сохранены.'
  }, 'Не удалось сохранить лимиты тарифа.')
}

function attach() {
  const id = plan.value?.id
  if (!id || !modelValidation.valid()) return
  return run(async () => {
    const added = await platform.attach(id, modelForm.uuid.trim())
    if (!models.value.some(model => model.id === added.id)) models.value = [...models.value, added]
    modelForm.uuid = ''
    modelValidation.reset()
    notice.value = 'Модель подключена к тарифу.'
  }, 'Не удалось подключить модель. Проверьте UUID и статус модели.')
}

function check(model: PlanModel) {
  const id = plan.value?.id
  if (!id) return
  return run(async () => {
    notice.value = await platform.check(id, model.modelCatalogItem.id)
      ? 'Модель подключена к тарифу.'
      : 'Модель не подключена к тарифу.'
  }, 'Не удалось проверить подключение модели.')
}
</script>

<template>
  <AdminList title="Тарифы" action="Создать тариф" empty="Тарифов пока нет" :columns="columns" :rows="rows"
    :loading="loading" :error="listError" @create="start" @select="open" @retry="list.load">
    <template #cells="{ id }">
      <td>{{ byId.get(id)?.name }}</td>
      <td class="admin-number">{{ money(byId.get(id)) }}</td>
      <td class="admin-number">{{ byId.get(id)?.durationDays }} дн.</td>
      <td class="admin-number">{{ byId.get(id)?.maxVenues ?? '—' }}</td>
      <td class="admin-number">{{ byId.get(id)?.maxEmployeesPerVenue ?? '—' }}</td>
      <td><AdminStatus :label="byId.get(id)?.isActive ? 'Активен' : 'Неактивен'" :state="byId.get(id)?.isActive ? 'active' : 'inactive'" /></td>
    </template>
  </AdminList>

  <AppDrawer admin :open="mode !== null" :title="mode === 'create' ? 'Новый тариф' : plan?.name || 'Тариф'" @close="close">
    <form v-if="mode === 'create'" id="admin-plan" class="admin-form" novalidate @submit.prevent="create">
      <section class="admin-block">
        <AppTextField v-model="form.name" label="Название" name="name" required maxlength="150" :error="validation.error('name')" @blur="validation.touch('name')" />
        <AppTextArea v-model="form.description" label="Описание" name="description" :rows="3" />
        <div class="admin-grid admin-grid--pricing">
          <AppTextField v-model="form.price" label="Цена" name="price" mask="grouped" inputmode="numeric" required :error="validation.error('price')" @blur="validation.touch('price')" />
          <AppTextField v-model="form.currency" label="Валюта" name="currency" maxlength="10" placeholder="RUB" />
          <AppTextField v-model="form.durationDays" label="Срок" name="durationDays" mask="grouped" inputmode="numeric" required :error="validation.error('durationDays')" @blur="validation.touch('durationDays')">
            <template #trailing>дней</template>
          </AppTextField>
        </div>
      </section>
      <section class="admin-block">
        <h3>Лимиты</h3>
        <div class="admin-grid">
          <AppTextField v-for="field in limitsFields" :key="field.key" v-model="form[field.key]" :label="field.label" :name="field.key" required mask="grouped" inputmode="numeric" :error="validation.error(field.key)" @blur="validation.touch(field.key)" />
          <AppTextField v-for="field in otherNumbers" :key="field.key" v-model="form[field.key]" :label="field.label" :name="field.key" placeholder="Не указано" mask="grouped" inputmode="numeric" :error="validation.error(field.key)" @blur="validation.touch(field.key)" />
        </div>
        <AppSwitch v-model="active" label="Тариф активен" name="isActive" />
      </section>
    </form>
    <div v-else-if="plan" class="admin-form">
      <section class="admin-block">
        <div class="admin-inline admin-summary">
          <AdminStatus :label="plan.isActive ? 'Активен' : 'Неактивен'" :state="plan.isActive ? 'active' : 'inactive'" />
          <span>{{ money(plan) }}</span><span>{{ plan.durationDays }} дн.</span>
        </div>
        <p v-if="plan.description" class="admin-hint">{{ plan.description }}</p>
        <p class="admin-hint">Цена и срок задаются при создании тарифа. Для другой цены или срока создайте новый тариф.</p>
      </section>
      <section class="admin-block">
        <h3>Лимиты</h3>
        <dl class="admin-data">
          <template v-if="!editing">
            <dt>Заведения</dt><dd>{{ plan.maxVenues ?? '—' }}</dd>
            <dt>Сотрудников на заведение</dt><dd>{{ plan.maxEmployeesPerVenue ?? '—' }}</dd>
          </template>
          <dt>Камеры</dt><dd>{{ plan.maxCameras ?? '—' }}</dd>
          <dt>Хранение видео</dt><dd>{{ plan.videoRetentionDays == null ? '—' : plan.videoRetentionDays + ' дн.' }}</dd>
        </dl>
        <form v-if="editing" class="admin-form" novalidate @submit.prevent="saveLimits">
          <AppTextField v-for="field in limitsFields" :key="field.key" v-model="limits[field.key]" :label="field.label" :name="field.key" required mask="grouped" inputmode="numeric" :error="limitsValidation.error(field.key)" @blur="limitsValidation.touch(field.key)" />
          <div class="dialog-actions">
            <AppButton class="action-back" variant="white" :disabled="pending" @click="editing = false">Отмена</AppButton>
            <AppButton type="submit" :loading="pending">Сохранить лимиты</AppButton>
          </div>
        </form>
        <AppButton v-else variant="white" class="admin-section-action" :disabled="detailLoading || pending" @click="editLimits">Изменить лимиты</AppButton>
      </section>
      <section class="admin-block">
        <h3>Модели тарифа</h3>
        <p v-if="models.length" class="admin-hint">Подключённую модель сейчас нельзя отвязать от тарифа.</p>
        <p v-if="detailLoading" class="admin-hint">Загрузка моделей…</p>
        <AppDetailState v-else-if="!models.length && !error" :icon="Cube" title="Модели ещё не подключены"
          :description="plan.isActive ? 'Укажите UUID модели, чтобы подключить её к тарифу.' : undefined" compact />
        <div v-for="model in models" :key="model.id" class="admin-inline admin-model-row">
          <span class="admin-cell"><AppIcon :icon="Cube" size="md" />{{ model.modelCatalogItem.name }}</span>
          <AppButton variant="white" size="sm" :disabled="pending" @click="check(model)">Проверить</AppButton>
        </div>
        <form class="admin-form admin-form--model" novalidate @submit.prevent="attach">
          <AppTextField v-model="modelForm.uuid" label="UUID модели" name="modelId" maxlength="36" placeholder="Введите UUID модели" :error="modelValidation.error('uuid')" @blur="modelValidation.touch('uuid')" />
          <AppButton type="submit" :loading="pending" :disabled="detailLoading || !plan.isActive">Подключить модель</AppButton>
        </form>
      </section>
    </div>
    <p v-if="error" class="admin-feedback" role="alert">{{ error }}</p>
    <p v-if="notice" class="admin-feedback" role="status">{{ notice }}</p>
    <template v-if="mode === 'create'" #footer>
      <AppButton class="action-back" variant="white" :disabled="pending" @click="close">Отмена</AppButton>
      <AppButton type="submit" form="admin-plan" :loading="pending">Создать тариф</AppButton>
    </template>
  </AppDrawer>
</template>
