<script setup lang="ts">
import { RouterLink } from 'vue-router'

defineProps<{
  to?: string
}>()
</script>

<template>
  <component :is="to ? RouterLink : 'div'" v-bind="to ? { to } : {}" class="brand">
    <span class="brand__mark">H</span>
    <span class="brand__name">Hodar</span>
  </component>
</template>

<style lang="scss" scoped>
.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  color: inherit;
  text-decoration: none;

  &__mark {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: var(--violet);
    color: var(--white-100);
    font-family: var(--font-heading);
    font-size: 18px;
    font-weight: 700;
  }

  &__name {
    font-family: var(--font-heading);
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -0.03em;
  }
}
</style>
