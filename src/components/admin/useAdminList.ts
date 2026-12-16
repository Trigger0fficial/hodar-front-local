import { computed, onMounted, ref, shallowRef } from 'vue'
import { platformError } from '@/api/platform'

export function useAdminList<T extends { id: string }>(fetchList: () => Promise<T[]>, label: (item: T) => string) {
  const items = shallowRef<T[]>([])
  const loading = ref(true)
  const error = ref('')
  const byId = computed(() => new Map(items.value.map(item => [item.id, item])))
  const rows = computed(() => items.value.map(item => ({ id: item.id, label: label(item) })))

  async function load() {
    loading.value = true
    error.value = ''
    try {
      items.value = await fetchList()
    } catch (issue) {
      error.value = platformError(issue, 'Не удалось загрузить список.')
    } finally {
      loading.value = false
    }
  }

  function store(item: T) {
    items.value = byId.value.has(item.id)
      ? items.value.map(previous => previous.id === item.id ? item : previous)
      : [item, ...items.value]
  }

  onMounted(load)
  return { items, loading, error, byId, rows, load, store }
}
