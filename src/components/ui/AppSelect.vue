<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useId, watch } from 'vue'
import { Down } from '@icon-park/vue-next'
import AppIcon from './AppIcon.vue'
import { useShownError } from './field-error'

const props = defineProps<{
  label: string
  name: string
  options: { value: string; label: string }[]
  placeholder?: string
  searchable?: boolean
  error?: string
  required?: boolean
  disabled?: boolean
}>()

const emit = defineEmits<{
  blur: []
}>()

const model = defineModel<string>({ required: true })
const shownError = useShownError(() => props.error)
const fieldId = useId()
const rootRef = ref<HTMLElement | null>(null)
const open = ref(false)
const query = ref('')
const searchRef = ref<HTMLInputElement | null>(null)
const menuStyle = ref<Record<string, string>>({})

const selected = computed(() => props.options.find((option) => option.value === model.value))
const visibleOptions = computed(() => {
  const needle = query.value.trim().toLowerCase()
  if (!needle) {
    return props.options
  }
  return props.options.filter((option) => option.label.toLowerCase().includes(needle))
})

function placeMenu() {
  const box = rootRef.value?.getBoundingClientRect()
  if (!box) {
    return
  }

  const spaceBelow = window.innerHeight - box.bottom
  const openUp = spaceBelow < 280 && box.top > spaceBelow
  menuStyle.value = {
    left: `${box.left}px`,
    width: `${box.width}px`,
    top: openUp ? 'auto' : `${box.bottom + 6}px`,
    bottom: openUp ? `${window.innerHeight - box.top + 6}px` : 'auto',
  }
}

async function toggle() {
  open.value = !open.value
  if (open.value) {
    query.value = ''
    placeMenu()
    await nextTick()
    searchRef.value?.focus()
  }
}

function choose(value: string) {
  model.value = value
  open.value = false
  emit('blur')
}

function onButtonBlur(event: FocusEvent) {
  const next = event.relatedTarget
  if (next instanceof Element && next.closest('.app-select__menu')) {
    return
  }
  window.setTimeout(() => {
    if (!open.value) {
      emit('blur')
    }
  }, 120)
}

function onPointerDown(event: PointerEvent) {
  const target = event.target as Node
  if (!rootRef.value?.contains(target) && !(target instanceof Element && target.closest('.app-select__menu'))) {
    open.value = false
  }
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    open.value = false
  }
}

watch(open, (value) => {
  if (value) {
    placeMenu()
  }
})

watch(() => props.disabled, disabled => {
  if (disabled) open.value = false
})

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKeyDown)
  window.addEventListener('resize', placeMenu)
  window.addEventListener('scroll', placeMenu, true)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('resize', placeMenu)
  window.removeEventListener('scroll', placeMenu, true)
})
</script>

<template>
  <div ref="rootRef" class="app-field" :class="{ 'app-field--invalid': Boolean(error) }">
    <label class="app-field__label" :for="fieldId">
      {{ label }}
      <span v-if="required" class="app-field__mark" aria-hidden="true">*</span>
    </label>
    <button
      :id="fieldId"
      class="app-field__shell"
      type="button"
      :disabled="disabled"
      :aria-expanded="open"
      aria-haspopup="listbox"
      :aria-invalid="Boolean(error) || undefined"
      @click="toggle"
      @blur="onButtonBlur"
    >
      <span class="app-field__value" :class="{ 'app-field__value--empty': !selected }">
        {{ selected?.label || placeholder || 'Выберите' }}
      </span>
      <AppIcon class="app-field__chevron" :class="{ 'app-field__chevron--open': open }" :icon="Down" size="sm" />
    </button>
    <input type="hidden" :name="name" :value="model" />
    <div class="app-field__note" :class="{ 'app-field__note--open': Boolean(error) }">
      <div>
        <p class="app-field__error">{{ shownError }}</p>
      </div>
    </div>
    <Teleport to="body">
      <div v-if="open" class="app-select__menu" :style="menuStyle" role="listbox">
        <input
          v-if="searchable"
          ref="searchRef"
          v-model="query"
          class="app-select__search"
          type="search"
          placeholder="Найти"
          :aria-label="`Поиск: ${label}`"
        />
        <p v-if="visibleOptions.length === 0" class="app-select__empty">Ничего не найдено</p>
        <button
          v-for="option in visibleOptions"
          :key="option.value || 'empty'"
          class="app-select__option"
          type="button"
          role="option"
          :aria-selected="option.value === model"
          :data-current="option.value === model"
          @click="choose(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
    </Teleport>
  </div>
</template>
