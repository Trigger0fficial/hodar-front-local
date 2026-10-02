<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { Calendar, Left, Right } from '@icon-park/vue-next'
import AppIcon from './AppIcon.vue'
import { useShownError } from './field-error'

const props = defineProps<{
  label: string
  name: string
  placeholder?: string
  error?: string
  required?: boolean
  min?: string
  disabled?: boolean
}>()

const emit = defineEmits<{
  blur: []
}>()

const model = defineModel<string>({ required: true })
const shownError = useShownError(() => props.error)
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const view = ref(new Date())
const panelStyle = ref<Record<string, string>>({})

const months = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
]
const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

function parseIso(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null
  }
  const date = new Date(`${value}T12:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

function iso(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function blocked(date: Date) {
  return Boolean(props.min && iso(date) < props.min)
}

const todayIso = computed(() => iso(new Date()))
const monthKey = computed(() => `${view.value.getFullYear()}-${view.value.getMonth()}`)
const canPickToday = computed(() => !props.min || todayIso.value >= props.min)

const caption = computed(() => {
  const parsed = parseIso(model.value)
  if (!parsed) {
    return ''
  }
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(parsed)
})

const cells = computed(() => {
  const year = view.value.getFullYear()
  const month = view.value.getMonth()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7
  const count = new Date(year, month + 1, 0).getDate()
  const items: Array<Date | null> = []
  for (let index = 0; index < offset; index += 1) {
    items.push(null)
  }
  for (let day = 1; day <= count; day += 1) {
    items.push(new Date(year, month, day, 12))
  }
  return items
})

const canGoBack = computed(() => {
  if (!props.min) {
    return true
  }
  const previousEnd = new Date(view.value.getFullYear(), view.value.getMonth(), 0, 12)
  return iso(previousEnd) >= props.min
})

function focusMonth() {
  const selected = parseIso(model.value)
  const earliest = parseIso(props.min ?? '')
  if (selected && (!earliest || iso(selected) >= (props.min ?? ''))) {
    view.value = selected
    return
  }
  view.value = earliest ?? new Date()
}

function place() {
  const trigger = root.value?.querySelector('button')
  if (!trigger) {
    return
  }
  const box = trigger.getBoundingClientRect()
  const width = Math.round(Math.min(Math.max(box.width, 280), 340))
  const height = 380
  let top = box.bottom + 10
  if (top + height > window.innerHeight - 12) {
    top = Math.max(12, box.top - height - 10)
  }
  let left = Math.min(box.left, window.innerWidth - width - 12)
  left = Math.max(12, left)
  panelStyle.value = {
    position: 'fixed',
    top: `${top}px`,
    left: `${left}px`,
    width: `${width}px`,
    zIndex: '420',
  }
}

function shift(delta: number) {
  if (delta < 0 && !canGoBack.value) {
    return
  }
  view.value = new Date(view.value.getFullYear(), view.value.getMonth() + delta, 1, 12)
}

function pickToday() {
  if (!canPickToday.value) return
  const today = new Date()
  choose(new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12))
}

function choose(date: Date) {
  if (blocked(date)) {
    return
  }
  model.value = iso(date)
  open.value = false
  emit('blur')
}

function toggle() {
  if (props.disabled) {
    return
  }
  open.value = !open.value
  if (open.value) {
    focusMonth()
    place()
  } else {
    emit('blur')
  }
}

function onPointer(event: PointerEvent) {
  const target = event.target as Node
  if (root.value?.contains(target)) {
    return
  }
  if ((target as HTMLElement).closest?.('.app-date__panel')) {
    return
  }
  if (open.value) {
    emit('blur')
  }
  open.value = false
}

function onLayout() {
  if (open.value) {
    place()
  }
}

watch(open, (value) => {
  if (value) {
    document.addEventListener('pointerdown', onPointer)
    window.addEventListener('resize', onLayout)
    window.addEventListener('scroll', onLayout, true)
  } else {
    document.removeEventListener('pointerdown', onPointer)
    window.removeEventListener('resize', onLayout)
    window.removeEventListener('scroll', onLayout, true)
  }
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', onPointer)
  window.removeEventListener('resize', onLayout)
  window.removeEventListener('scroll', onLayout, true)
})
</script>

<template>
  <div ref="root" class="app-field app-date" :class="{ 'app-field--invalid': Boolean(error), 'app-date--off': disabled }">
    <span class="app-field__label">
      {{ label }}
      <span v-if="required" class="app-field__mark" aria-hidden="true">*</span>
    </span>
    <button
      class="app-field__shell app-date__trigger"
      type="button"
      :name="name"
      :disabled="disabled"
      :aria-label="caption ? `${label}, ${caption}` : label"
      @click="toggle"
    >
      <span class="app-field__addon">
        <AppIcon :icon="Calendar" size="md" />
      </span>
      <span class="app-date__value" :data-empty="!caption">{{ caption || placeholder || 'Выберите дату' }}</span>
    </button>
    <Teleport to="body">
      <div v-if="open" class="app-date__panel" :style="panelStyle">
        <div class="app-date__top">
          <div>
            <span class="app-date__year">{{ view.getFullYear() }}</span>
            <strong>{{ months[view.getMonth()] }}</strong>
          </div>
          <div class="app-date__nav">
            <button type="button" aria-label="Предыдущий месяц" :disabled="!canGoBack" @click="shift(-1)">
              <AppIcon :icon="Left" size="sm" />
            </button>
            <button type="button" aria-label="Следующий месяц" @click="shift(1)">
              <AppIcon :icon="Right" size="sm" />
            </button>
          </div>
        </div>
        <div class="app-date__week">
          <span v-for="day in weekdays" :key="day">{{ day }}</span>
        </div>
        <Transition name="app-date-shift" mode="out-in">
          <div :key="monthKey" class="app-date__grid">
            <button
              v-for="(date, index) in cells"
              :key="index"
              type="button"
              class="app-date__day"
              :disabled="!date"
              :data-off="date ? blocked(date) : false"
              :data-on="date ? iso(date) === model : false"
              :data-today="date ? iso(date) === todayIso : false"
              @click="date && choose(date)"
            >
              {{ date ? date.getDate() : '' }}
            </button>
          </div>
        </Transition>
        <button v-if="canPickToday" type="button" class="app-date__today" @click="pickToday">Сегодня</button>
      </div>
    </Teleport>
    <div class="app-field__note" :class="{ 'app-field__note--open': Boolean(error) }">
      <div>
        <p class="app-field__error">{{ shownError }}</p>
      </div>
    </div>
  </div>
</template>

<style lang="scss">
.app-date--off {
  opacity: 0.45;
}

.app-date__trigger {
  width: 100%;
  color: var(--black-100);
  text-align: left;

  &:disabled {
    cursor: default;
  }
}

.app-date__value {
  flex: 1;
  padding: 14px 0;
  font-size: 16px;

  &[data-empty='true'] {
    color: var(--black-60);
  }
}

.app-date__panel {
  padding: 16px 16px 12px;
  border: 1px solid var(--white-70);
  border-radius: var(--radius-xl);
  background: var(--white-100);
  animation: app-date-in 0.28s var(--ease-out);
}

.app-date__top {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.app-date__year {
  display: block;
  margin-bottom: 4px;
  color: var(--violet-light);
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.14em;
}

.app-date__top strong {
  color: var(--black-100);
  font-family: var(--font-heading);
  font-size: 28px;
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1.05;
}

.app-date__nav {
  display: flex;
  gap: 4px;
  margin-bottom: 2px;

  button {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--black-70);

    &:hover:not(:disabled) {
      background: var(--white-90);
      color: var(--violet);
    }

    &:disabled {
      opacity: 0.45;
      cursor: default;
    }
  }
}

.app-date__week,
.app-date__grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
}

.app-date__week {
  margin-bottom: 6px;

  span {
    color: var(--black-60);
    font-family: var(--font-heading);
    font-size: 13px;
    font-weight: 600;
    text-align: center;
  }
}

.app-date__day {
  display: grid;
  place-items: center;
  height: 34px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--black-80);
  font-family: var(--font-heading);
  font-size: 14px;
  font-weight: 600;

  &:disabled {
    visibility: hidden;
  }

  &[data-off='true'] {
    visibility: visible;
    color: var(--black-60);
    opacity: 0.45;
    cursor: default;
  }

  &[data-today='true']:not([data-on='true']) {
    border-color: var(--violet-light);
    color: var(--violet);
  }

  &[data-on='true'] {
    border-color: var(--violet);
    background: var(--violet);
    color: var(--white-100);
  }

  &:hover:not(:disabled, [data-on='true'], [data-off='true']) {
    background: var(--white-90);
  }

  &:focus-visible {
    outline: 2px solid var(--violet);
    outline-offset: 2px;
  }
}

.app-date__today {
  margin-top: 8px;
  padding: 8px 10px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--violet);
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 600;

  &:hover {
    background: var(--white-90);
  }
}

.app-date-shift-enter-active,
.app-date-shift-leave-active {
  transition: opacity 0.22s var(--ease-out);
}

.app-date-shift-enter-from,
.app-date-shift-leave-to {
  opacity: 0;
}

@keyframes app-date-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-date__panel {
    animation: none;
  }

  .app-date-shift-enter-active,
  .app-date-shift-leave-active {
    transition: none;
  }
}
</style>
