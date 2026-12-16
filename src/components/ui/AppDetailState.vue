<script setup lang="ts">
import type { Component } from 'vue'
import AppIcon from './AppIcon.vue'

defineProps<{
  icon: Component
  title: string
  description?: string
  compact?: boolean
}>()
</script>

<template>
  <div class="detail-state" :class="{ 'detail-state--compact': compact }">
    <span class="detail-state__icon">
      <AppIcon :icon="icon" :size="compact ? 'xl' : 'display'" />
    </span>
    <div class="detail-state__copy">
      <strong>{{ title }}</strong>
      <p v-if="description">{{ description }}</p>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.detail-state {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 14px;
  min-width: 0;
  padding: clamp(20px, 4vh, 38px) 12px;
  text-align: center;
}

.detail-state__icon {
  display: grid;
  width: 76px;
  height: 76px;
  place-items: center;
  border: 1px solid var(--white-80);
  border-radius: 22px;
  background: var(--white-100);
  color: var(--violet);
}

.detail-state__copy {
  display: grid;
  gap: 5px;
  max-width: 36ch;

  strong {
    font: 700 16px / 1.35 var(--font-heading);
    color: var(--black-100);
  }

  p {
    margin: 0;
    color: var(--black-70);
    font-size: 13px;
    line-height: 1.5;
  }
}

.detail-state--compact {
  gap: 10px;
  padding-block: 16px;

  .detail-state__icon {
    width: 52px;
    height: 52px;
    border-radius: 15px;
  }
}
</style>
