<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'primary' | 'white' | 'transparent'
    size?: 'md' | 'sm'
    block?: boolean
    type?: 'button' | 'submit'
    disabled?: boolean
    loading?: boolean
    form?: string
  }>(),
  {
    variant: 'primary',
    size: 'md',
    block: false,
    type: 'button',
    disabled: false,
    loading: false,
  },
)
</script>

<template>
  <button
    class="app-button"
    :class="[
      `app-button--${variant}`,
      { 'app-button--sm': size === 'sm', 'app-button--block': block },
    ]"
    :type="type"
    :disabled="disabled || loading"
    :form="form"
  >
    <slot />
  </button>
</template>
