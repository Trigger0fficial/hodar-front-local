import { ref, watch, type WatchSource } from 'vue'

export function useShownError(source: WatchSource<string | undefined>) {
  const shown = ref('')
  watch(
    source,
    (value) => {
      if (value) {
        shown.value = value
      }
    },
    { immediate: true },
  )
  return shown
}
