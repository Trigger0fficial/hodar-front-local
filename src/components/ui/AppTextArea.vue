<script setup lang="ts">
import { useId } from 'vue'
import { useShownError } from './field-error'

const props = defineProps<{
  label: string
  name: string
  placeholder?: string
  error?: string
  required?: boolean
  maxlength?: number | string
  rows?: number
}>()

const emit = defineEmits<{
  blur: []
}>()

const model = defineModel<string>({ required: true })
const fieldId = useId()
const shownError = useShownError(() => props.error)
</script>

<template>
  <div class="app-field" :class="{ 'app-field--invalid': Boolean(error) }">
    <label class="app-field__label" :for="fieldId">
      {{ label }}
      <span v-if="required" class="app-field__mark" aria-hidden="true">*</span>
    </label>
    <span class="app-field__shell app-field__shell--area">
      <textarea
        :id="fieldId"
        v-model="model"
        class="app-field__control app-field__control--area"
        :name="name"
        :placeholder="placeholder"
        :maxlength="maxlength"
        :rows="rows ?? 4"
        :aria-invalid="Boolean(error) || undefined"
        :aria-describedby="error ? `${fieldId}-error` : undefined"
        @blur="emit('blur')"
      />
    </span>
    <div class="app-field__note" :class="{ 'app-field__note--open': Boolean(error) }">
      <div>
        <p :id="error ? `${fieldId}-error` : undefined" class="app-field__error">{{ shownError }}</p>
      </div>
    </div>
  </div>
</template>
