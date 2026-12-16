<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { CheckOne } from '@icon-park/vue-next'
import { lockScroll, unlockScroll } from '@/utils/scroll-lock'
import AppIcon from './AppIcon.vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    tone?: 'ok' | 'warn' | 'action'
    compact?: boolean
  }>(),
  { tone: 'ok' },
)

const emit = defineEmits<{
  close: []
}>()

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    emit('close')
  }
}

watch(
  () => props.open,
  (open, previous) => {
    if (open && !previous) lockScroll()
    if (!open && previous) unlockScroll()
    if (open) document.addEventListener('keydown', onKeydown)
    else document.removeEventListener('keydown', onKeydown)
  },
)

onBeforeUnmount(() => {
  if (props.open) unlockScroll()
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="app-modal" role="presentation">
      <div class="app-modal__backdrop" @click="emit('close')" />
      <div
        class="app-modal__dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
      >
        <div v-if="!compact" class="app-modal__mark" :data-tone="tone === 'ok' ? undefined : tone">
          <slot name="mark">
            <AppIcon :icon="CheckOne" size="xl" theme="filled" />
          </slot>
        </div>
        <h2 class="app-modal__title">{{ title }}</h2>
        <div class="app-modal__body">
          <slot />
        </div>
        <div v-if="$slots.actions" class="app-modal__actions dialog-actions">
          <slot name="actions" />
        </div>
      </div>
    </div>
  </Teleport>
</template>
