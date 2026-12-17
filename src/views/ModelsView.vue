<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Cube, Right } from '@icon-park/vue-next'
import { platform, platformError, type CatalogModel, type Plan, type PlanDetail, type PlanModel } from '@/api/platform'
import { AppButton, AppDrawer, AppIcon, AppSelect } from '@/components/ui'
import AdminStatus from '@/components/admin/AdminStatus.vue'
import ModelAttachDrawer from '@/components/admin/ModelAttachDrawer.vue'
import AppDetailState from '@/components/ui/AppDetailState.vue'

const plans = ref<Plan[]>([])
const links = ref<{ plan: Plan; link: PlanModel }[]>([])
const filter = ref('all')
const loading = ref(true)
const error = ref('')
const selectedId = ref('')
const attaching = ref(false)
const fromDetail = ref(false)
const notice = ref('')
const options = computed(() => [{ value: 'all', label: 'Все тарифы' }, ...plans.value.map(plan => ({ value: plan.id, label: plan.name }))])
const models = computed(() => {
  const result = new Map<string, { model: CatalogModel; plans: Plan[] }>()
  for (const { plan, link } of links.value) {
    const model = link.modelCatalogItem
    const existing = result.get(model.id)
    if (existing) existing.plans.push(plan)
    else result.set(model.id, { model, plans: [plan] })
  }
  return result
})
const rows = computed(() => [...models.value.values()].filter(item => filter.value === 'all' || item.plans.some(plan => plan.id === filter.value)))
const selected = computed(() => models.value.get(selectedId.value))
const violationTypes = computed(() => selected.value?.model.violationTypes?.filter(item => item.isAvailable !== false) ?? [])
const syncDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })
const lastSync = computed(() => {
  const date = Date.parse(selected.value?.model.syncedAt ?? '')
  return Number.isFinite(date) ? syncDate.format(date) : ''
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    plans.value = await platform.plans()
    links.value = (await Promise.all(plans.value.map(async plan =>
      (await platform.plan(plan.id)).models.map(link => ({ plan, link })),
    ))).flat()
  } catch (issue) {
    error.value = platformError(issue, 'Не удалось загрузить модели тарифов.')
  } finally {
    loading.value = false
  }
}

function openAttach(detail = false) {
  fromDetail.value = detail
  notice.value = ''
  attaching.value = true
}

function attached(plan: PlanDetail) {
  links.value = [...links.value.filter(item => item.plan.id !== plan.id), ...plan.models.map(link => ({ plan, link }))]
  if (filter.value !== 'all') filter.value = plan.id
  attaching.value = false
  notice.value = 'Модель подключена к тарифу «' + plan.name + '».'
}

onMounted(load)
</script>

<template>
  <section class="admin-page">
    <header class="admin-model-heading">
      <h1>ИИ-модели</h1>
      <p>Модели, подключённые к тарифам</p>
    </header>
    <div class="admin-model-toolbar">
      <AppSelect v-model="filter" label="Тариф" name="modelPlanFilter" :options="options" />
      <AppButton :disabled="loading || !plans.some(plan => plan.isActive)" @click="openAttach()">Подключить к тарифу</AppButton>
    </div>
    <p v-if="notice" class="admin-feedback" role="status">{{ notice }}</p>
    <div v-if="loading || error || !rows.length" class="admin-page__state">
      <p v-if="loading" role="status">Загрузка моделей…</p>
      <template v-else-if="error"><p role="alert">{{ error }}</p><AppButton variant="white" @click="load">Повторить</AppButton></template>
      <AppDetailState v-else :icon="Cube" title="Подключённых моделей пока нет" compact />
    </div>
    <div v-else class="admin-table">
      <table>
        <thead><tr><th scope="col">Модель</th><th scope="col">Типы нарушений</th><th scope="col">Тарифы</th><th scope="col">Статус</th></tr></thead>
        <tbody>
          <tr v-for="{ model, plans: attachedPlans } in rows" :key="model.id" @click="selectedId = model.id">
            <td><button class="admin-model-open admin-cell" type="button" @click.stop="selectedId = model.id">
              <AppIcon :icon="Cube" size="lg" />
              <span>{{ model.name }}<small>{{ model.externalModelId }}</small></span>
            </button></td>
            <td>{{ model.violationTypes?.filter(type => type.isAvailable !== false).length ?? '—' }}</td>
            <td>{{ attachedPlans.map(plan => plan.name).join(', ') }}</td>
            <td><AdminStatus :state="model.status === 'active' ? 'active' : 'inactive'" :label="model.status === 'active' ? 'Активна' : 'Неактивна'" /></td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <AppDrawer admin :open="Boolean(selected) && !attaching" :title="selected?.model.name || 'Модель'" @close="selectedId = ''">
    <div v-if="selected" class="admin-form">
      <section class="admin-block">
        <AdminStatus :state="selected.model.status === 'active' ? 'active' : 'inactive'" :label="selected.model.status === 'active' ? 'Активна' : 'Неактивна'" />
        <dl class="admin-model-facts">
          <div><dt>Внешний ID</dt><dd>{{ selected.model.externalModelId }}</dd></div>
          <div v-if="lastSync"><dt>Обновлено из каталога</dt><dd>{{ lastSync }}</dd></div>
          <div v-if="selected.model.purpose"><dt>Назначение</dt><dd>{{ selected.model.purpose }}</dd></div>
        </dl>
        <p v-if="selected.model.description" class="admin-hint">{{ selected.model.description }}</p>
      </section>
      <section class="admin-block">
        <h3>Подключённые тарифы</h3>
        <ul class="admin-model-rows">
          <li v-for="plan in selected.plans" :key="plan.id" class="admin-model-rows__link">
            <RouterLink :to="{ name: 'tariffs', query: { plan: plan.id } }">
              {{ plan.name }}<AppIcon :icon="Right" size="sm" />
            </RouterLink>
          </li>
        </ul>
      </section>
      <section class="admin-block">
        <h3>Типы нарушений</h3>
        <ul v-if="violationTypes.length" class="admin-model-rows">
          <li v-for="type in violationTypes" :key="type.externalViolationTypeId">
            {{ type.name }}
            <small v-if="type.supportsTimeRange" class="admin-hint"> · Поддерживает расписание</small>
          </li>
        </ul>
        <AppDetailState v-else :icon="Cube" title="Типы нарушений не указаны" compact />
      </section>
      <p v-if="notice" class="admin-feedback" role="status">{{ notice }}</p>
    </div>
    <template #footer>
      <AppButton variant="white" class="action-back" @click="selectedId = ''">Закрыть</AppButton>
      <AppButton :disabled="selected?.model.status !== 'active'" @click="openAttach(true)">Подключить к тарифу</AppButton>
    </template>
  </AppDrawer>
  <ModelAttachDrawer :open="attaching" :plans="plans" :model-id="fromDetail ? selectedId : undefined"
    @close="attaching = false" @attached="attached" />
</template>
