<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { Cube, Info } from '@icon-park/vue-next'
import { ApiError } from '@/api/http'
import { platform, platformError, type CatalogEntry, type Plan, type PlanDetail } from '@/api/platform'
import { AppButton, AppDrawer, AppIcon, AppSelect } from '@/components/ui'
import AppDetailState from '@/components/ui/AppDetailState.vue'

const props = defineProps<{ open: boolean; plans: Plan[]; fixedPlan?: Plan; modelId?: string; context?: string }>()
const emit = defineEmits<{ close: []; attached: [plan: PlanDetail] }>()
const formId = useId()
const planId = ref('')
const modelId = ref('')
const catalog = ref<CatalogEntry[]>([])
const plan = ref<PlanDetail>()
const loading = ref(false)
const pending = ref(false)
const loadError = ref('')
const saveError = ref('')
const saved = ref(false)
let loadRequest = 0

const planOptions = computed(() => (props.fixedPlan ? [props.fixedPlan] : props.plans)
  .filter(item => item.isActive).map(item => ({ value: item.id, label: item.name })))
const modelOptions = computed(() => {
  const assigned = new Set(plan.value?.models.map(link => link.modelCatalogItem.id))
  return catalog.value.filter(item => item.status === 'active' && !assigned.has(item.id))
    .map(item => ({ value: item.id, label: item.name }))
})
const canSelect = computed(() => !!plan.value?.isActive && !loading.value && !loadError.value && modelOptions.value.length > 0)

async function load() {
  const request = ++loadRequest
  loading.value = true
  loadError.value = ''
  try {
    const [entries, detail] = await Promise.all([platform.catalog(), planId.value ? platform.plan(planId.value) : undefined])
    if (request !== loadRequest || !props.open) return
    catalog.value = entries
    plan.value = detail
    if (!modelOptions.value.some(option => option.value === modelId.value)) modelId.value = ''
    if (!modelId.value && modelOptions.value.some(option => option.value === props.modelId)) modelId.value = props.modelId ?? ''
  } catch (issue) {
    if (request === loadRequest && props.open) loadError.value = platformError(issue, 'Не удалось загрузить каталог или тариф.')
  } finally {
    if (request === loadRequest) loading.value = false
  }
}

watch(() => props.open, open => {
  if (!open) {
    loadRequest++
    return
  }
  planId.value = props.fixedPlan?.id ?? ''
  modelId.value = ''
  plan.value = undefined
  catalog.value = []
  saveError.value = ''
  saved.value = false
  void load()
})

function changePlan(value: string) {
  planId.value = value
  modelId.value = ''
  plan.value = undefined
  saveError.value = ''
  void load()
}

async function submit() {
  if (pending.value || (!saved.value && (!canSelect.value || !modelOptions.value.some(option => option.value === modelId.value)))) return
  pending.value = true
  saveError.value = ''
  try {
    if (!saved.value) {
      await platform.attach(planId.value, modelId.value)
      saved.value = true
    }
    emit('attached', await platform.plan(planId.value))
  } catch (issue) {
    saveError.value = saved.value
      ? 'Комплекс добавлен. Повторите загрузку состава тарифа.'
      : platformError(issue, 'Не удалось добавить комплекс.')
    if (!saved.value && issue instanceof ApiError && [400, 404].includes(issue.status)) await load()
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <AppDrawer admin :open="open" :context="context" title="Добавить комплекс" @close="!pending && $emit('close')">
    <form :id="formId" class="admin-form admin-model-attach" novalidate @submit.prevent="submit">
      <div v-if="fixedPlan" class="admin-model-field">
        <strong>Тариф</strong>
        <span>{{ fixedPlan.name }}</span>
      </div>
      <AppSelect v-else :model-value="planId" label="Тариф" name="planId" required :options="planOptions"
        :disabled="pending || saved" @update:model-value="changePlan" />
      <AppSelect v-model="modelId" label="Комплекс" name="modelId" :options="modelOptions"
        placeholder="Выберите комплекс" required searchable :disabled="!canSelect || pending || saved" />
      <p class="admin-feedback admin-hint--icon"><AppIcon :icon="Info" size="sm" />Комплекс станет доступен по всем действующим лицензиям этого тарифа.</p>
      <p v-if="loading" class="admin-hint" role="status">Загрузка каталога…</p>
      <template v-else-if="loadError">
        <p class="admin-feedback" role="alert">{{ loadError }}</p>
        <AppButton variant="white" class="admin-section-action" @click="load">Повторить загрузку</AppButton>
      </template>
      <AppDetailState v-else-if="!catalog.length" :icon="Cube" title="Каталог комплексов пуст" compact />
      <AppDetailState v-else-if="!planOptions.length" :icon="Cube" title="Нет активных тарифов" compact />
      <AppDetailState v-else-if="planId && !canSelect" :icon="Cube" title="Нет комплексов для добавления" compact />
      <p v-if="saveError" class="admin-feedback" role="alert">{{ saveError }}</p>
    </form>
    <template #footer>
      <AppButton class="action-back" variant="white" :disabled="pending" @click="$emit('close')">Отмена</AppButton>
      <AppButton type="submit" :form="formId" :loading="pending" :disabled="!saved && (!canSelect || !modelId)">
        {{ saved ? 'Обновить тариф' : 'Добавить' }}
      </AppButton>
    </template>
  </AppDrawer>
</template>
