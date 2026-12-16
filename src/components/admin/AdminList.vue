<script setup lang="ts">
import { Right, Plus } from '@icon-park/vue-next'
import { AppButton, AppIcon } from '@/components/ui'

defineProps<{
  title: string
  action: string
  columns: { label: string; numeric?: boolean }[]
  rows: { id: string; label: string }[]
  loading: boolean
  error: string
  empty: string
}>()
defineEmits<{ create: []; select: [id: string]; retry: [] }>()
</script>

<template>
  <section class="admin-page">
    <header class="admin-page__header">
      <h1>{{ title }}</h1>
      <AppButton @click="$emit('create')"><AppIcon :icon="Plus" size="sm" />{{ action }}</AppButton>
    </header>
    <div v-if="loading || error || !rows.length" class="admin-page__state" :aria-busy="loading">
      <p v-if="loading">Загрузка…</p>
      <template v-else-if="error">
        <p role="alert">{{ error }}</p>
        <AppButton variant="white" @click="$emit('retry')">Повторить</AppButton>
      </template>
      <p v-else>{{ empty }}</p>
    </div>
    <div v-else class="admin-table">
      <table>
        <thead><tr>
          <th v-for="column in columns" :key="column.label" scope="col" :class="{ 'admin-number': column.numeric }">{{ column.label }}</th>
          <th scope="col"><span class="admin-sr-only">Действия</span></th>
        </tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id" @click="$emit('select', row.id)">
            <slot name="cells" :id="row.id" />
            <td class="admin-table__action">
              <button type="button" :aria-label="'Открыть ' + row.label" @click.stop="$emit('select', row.id)">
                <AppIcon :icon="Right" size="sm" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
