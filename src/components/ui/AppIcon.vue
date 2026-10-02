<script setup lang="ts">
import type { Component } from 'vue'

const sizes = {
  sm: 16,
  md: 20,
  lg: 24,
  xl: 32,
  display: 48,
} as const

const strokes = {
  sm: 3,
  md: 3,
  lg: 3.5,
  xl: 4,
  display: 4,
} as const

withDefaults(
  defineProps<{
    icon: Component
    size?: keyof typeof sizes
    theme?: 'outline' | 'filled'
  }>(),
  {
    size: 'md',
    theme: 'outline',
  },
)
</script>

<template>
  <span class="app-icon" aria-hidden="true">
    <component
      :is="icon"
      :size="sizes[size]"
      :stroke-width="strokes[size]"
      :theme="theme"
      fill="currentColor"
    />
  </span>
</template>

<style scoped>
.app-icon {
  display: inline-flex;
  flex: none;
  line-height: 0;
  color: inherit;
}

.app-icon :deep(svg) {
  display: block;
}
</style>
