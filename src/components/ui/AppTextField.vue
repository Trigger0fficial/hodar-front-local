<script setup lang="ts">
import { nextTick, useId } from 'vue'
import { caretAfterDigits, digitIndexBefore as groupedIndexBefore, formatGrouped } from '@/format-number'
import {
  caretAfterDigit,
  digitIndexBefore,
  formatPhone,
  phoneDigitLimit,
  phoneDigits,
  resolvePhoneInput,
} from '@/format-phone'
import { useShownError } from './field-error'

const props = defineProps<{
  label: string
  type?: 'text' | 'email' | 'password' | 'tel' | 'date'
  name: string
  autocomplete?: string
  placeholder?: string
  invalid?: boolean
  error?: string
  required?: boolean
  maxlength?: number | string
  inputmode?: 'text' | 'email' | 'tel' | 'numeric'
  mask?: 'phone' | 'grouped'
}>()

const emit = defineEmits<{
  blur: []
}>()

const model = defineModel<string>({ required: true })
const fieldId = useId()
const shownError = useShownError(() => props.error)

function placeCaret(input: HTMLInputElement, caret: number) {
  input.setSelectionRange(caret, caret)
  nextTick(() => {
    input.setSelectionRange(caret, caret)
  })
}

function commitPhone(input: HTMLInputElement, digits: string, digitCaret: number) {
  const text = formatPhone(digits)
  const caret = caretAfterDigit(text, digitCaret)
  model.value = text
  input.value = text
  placeCaret(input, caret)
}

function onKeyDown(event: KeyboardEvent) {
  if (props.mask === 'grouped') {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return
    }
    if (event.key.length === 1 && !/\d/.test(event.key)) {
      event.preventDefault()
    }
    return
  }
  if (props.mask !== 'phone') {
    return
  }
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return
  }

  const input = event.target as HTMLInputElement
  const start = input.selectionStart ?? 0
  const end = input.selectionEnd ?? start
  const digits = phoneDigits(input.value)

  if (event.key === 'Backspace' && start === end && start > 0 && /\D/.test(input.value[start - 1] ?? '')) {
    event.preventDefault()
    const index = digitIndexBefore(input.value, start)
    if (index === 0) {
      return
    }
    commitPhone(input, `${digits.slice(0, index - 1)}${digits.slice(index)}`, index - 1)
    return
  }

  if (event.key === 'Delete' && start === end && /\D/.test(input.value[start] ?? '')) {
    event.preventDefault()
    const index = digitIndexBefore(input.value, start)
    if (index >= digits.length) {
      return
    }
    commitPhone(input, `${digits.slice(0, index)}${digits.slice(index + 1)}`, index)
    return
  }

  if (/^\d$/.test(event.key) && start === end && digits.length >= phoneDigitLimit(digits)) {
    event.preventDefault()
    const index = digitIndexBefore(input.value, start)
    if (index >= digits.length) {
      return
    }
    commitPhone(
      input,
      `${digits.slice(0, index)}${event.key}${digits.slice(index + 1)}`,
      index + 1,
    )
  }
}

function onInput(event: Event) {
  const input = event.target as HTMLInputElement
  if (props.mask === 'grouped') {
    const digitsBefore = groupedIndexBefore(input.value, input.selectionStart ?? input.value.length)
    const text = formatGrouped(input.value)
    model.value = text
    input.value = text
    placeCaret(input, caretAfterDigits(text, digitsBefore))
    return
  }
  if (props.mask !== 'phone') {
    model.value = input.value
    return
  }

  const resolved = resolvePhoneInput(model.value, input.value, input.selectionStart ?? input.value.length)
  model.value = resolved.text
  input.value = resolved.text
  placeCaret(input, resolved.caret)
}
</script>

<template>
  <div class="app-field" :class="{ 'app-field--invalid': invalid || Boolean(error) }">
    <label class="app-field__label" :for="fieldId">
      {{ label }}
      <span v-if="required" class="app-field__mark" aria-hidden="true">*</span>
    </label>
    <span class="app-field__shell">
      <span v-if="$slots.leading" class="app-field__addon">
        <slot name="leading" />
      </span>
      <input
        :id="fieldId"
        class="app-field__control"
        :value="model"
        :type="type ?? 'text'"
        :name="name"
        :autocomplete="autocomplete"
        :placeholder="placeholder"
        :maxlength="maxlength"
        :inputmode="inputmode"
        :aria-required="required || undefined"
        :aria-invalid="invalid || Boolean(error) || undefined"
        :aria-describedby="error ? `${fieldId}-error` : undefined"
        @keydown="onKeyDown"
        @input="onInput"
        @blur="emit('blur')"
      />
      <span v-if="$slots.trailing" class="app-field__addon">
        <slot name="trailing" />
      </span>
    </span>
    <div class="app-field__note" :class="{ 'app-field__note--open': Boolean(error) }">
      <div>
        <p :id="error ? `${fieldId}-error` : undefined" class="app-field__error">{{ shownError }}</p>
      </div>
    </div>
  </div>
</template>
