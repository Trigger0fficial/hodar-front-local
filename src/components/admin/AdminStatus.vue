<script setup lang="ts">
import { CheckSmall, Pause, CloseSmall, Time, PreviewOpen } from '@icon-park/vue-next'
import { AppIcon } from '@/components/ui'

defineProps<{ label: string; state: 'active' | 'inactive' | 'suspended' | 'revoked' | 'expired' | 'scheduled' | 'absent' }>()
const icons = { active: CheckSmall, inactive: undefined, suspended: Pause, revoked: CloseSmall, expired: Time, scheduled: PreviewOpen, absent: undefined }
</script>

<template>
  <span class="admin-status" :data-state="state">
    <AppIcon v-if="icons[state]" :icon="icons[state]!" size="sm" />
    <span v-else class="admin-status__dot" aria-hidden="true" />
    {{ label }}
  </span>
</template>
