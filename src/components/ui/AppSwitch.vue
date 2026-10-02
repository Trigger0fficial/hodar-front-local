<script setup lang="ts">
defineProps<{
  label: string
  hint?: string
  name: string
}>()

const model = defineModel<boolean>({ required: true })
</script>

<template>
  <div class="app-switch">
    <span class="app-switch__copy">
      <span class="app-switch__label">{{ label }}</span>
      <span v-if="hint" class="app-switch__hint">{{ hint }}</span>
    </span>
    <button
      class="app-switch__track"
      type="button"
      role="switch"
      :name="name"
      :aria-checked="model"
      :aria-label="label"
      :data-on="model"
      @click="model = !model"
    >
      <span class="app-switch__thumb" />
    </button>
  </div>
</template>
