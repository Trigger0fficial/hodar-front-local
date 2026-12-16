<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Info } from '@icon-park/vue-next'
import { platform, platformError, type Plan, type PlanModel } from '@/api/platform'
import { AppButton, AppDrawer, AppIcon, AppSelect, AppTextField } from '@/components/ui'
import { useAdminValidation, uuidPattern } from './validation'

const props = defineProps<{ open: boolean; plans: Plan[]; fixedPlan?: Plan; modelId?: string; context?: string }>()
const emit = defineEmits<{ close: []; attached: [plan: Plan, link: PlanModel] }>()
const form = reactive({ planId: '', modelId: '' })
const pending = ref(false)
const error = ref('')
const eligible = computed(() => (props.fixedPlan ? [props.fixedPlan] : props.plans).filter(plan => plan.isActive))
const options = computed(() => eligible.value.map(plan => ({ value: plan.id, label: plan.name })))
const validation = useAdminValidation(form)
validation.rules.set('planId', value => eligible.value.some(plan => plan.id === value) ? '' : 'Выберите активный тариф.')
validation.rules.set('modelId', value => uuidPattern.test(value) ? '' : 'Введите корректный UUID модели.')

watch(() => props.open, open => {
  if (!open) return
  form.planId = props.fixedPlan?.id ?? ''
  form.modelId = props.modelId ?? ''
  error.value = ''
  validation.reset()
})

async function submit() {
  if (pending.value || !validation.valid()) return
  const plan = eligible.value.find(item => item.id === form.planId)
  if (!plan) return
  pending.value = true
  error.value = ''
  try {
    emit('attached', plan, await platform.attach(plan.id, form.modelId.trim()))
  } catch (issue) {
    error.value = platformError(issue, 'Не удалось подключить модель. Проверьте UUID и тариф.')
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <AppDrawer admin :open="open" :context="context" title="Подключить модель" @close="!pending && $emit('close')">
    <form id="admin-attach-model" class="admin-form admin-model-attach" novalidate @submit.prevent="submit">
      <div v-if="fixedPlan" class="admin-model-field">
        <strong>Тариф</strong>
        <span>{{ fixedPlan.name }}</span>
      </div>
      <AppSelect v-else v-model="form.planId" label="Тариф" name="planId" required :options="options"
        :error="validation.error('planId')" @blur="validation.touch('planId')" />
      <AppTextField v-model="form.modelId" label="UUID модели" name="modelId" placeholder="Введите UUID модели"
        maxlength="36" required :error="validation.error('modelId')" @blur="validation.touch('modelId')" />
      <p class="admin-feedback admin-hint--icon"><AppIcon :icon="Info" size="sm" />Модель станет доступна по всем действующим лицензиям этого тарифа.</p>
      <p v-if="!options.length" class="admin-hint">Нет активных тарифов для подключения.</p>
      <p v-if="error" class="admin-feedback" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <AppButton class="action-back" variant="white" :disabled="pending" @click="$emit('close')">Отмена</AppButton>
      <AppButton type="submit" form="admin-attach-model" :loading="pending" :disabled="!options.length">Подключить</AppButton>
    </template>
  </AppDrawer>
</template>
