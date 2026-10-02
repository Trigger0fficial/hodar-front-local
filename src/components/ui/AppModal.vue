<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { CheckOne } from '@icon-park/vue-next'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  open: boolean
  title: string
}>()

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
  (open) => {
    document.body.style.overflow = open ? 'hidden' : ''
  },
)

onBeforeUnmount(() => {
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="app-modal" role="presentation" @keydown="onKeydown">
      <div class="app-modal__backdrop" @click="emit('close')" />
      <div
        class="app-modal__dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
      >
        <div class="app-modal__mark">
          <slot name="mark">
            <AppIcon :icon="CheckOne" size="xl" theme="filled" />
          </slot>
        </div>
        <h2 class="app-modal__title">{{ title }}</h2>
        <div class="app-modal__body">
          <slot />
        </div>
        <div class="app-modal__actions">
          <slot name="actions" />
        </div>
      </div>
    </div>
  </Teleport>
</template>
