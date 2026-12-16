import { shallowReactive, ref } from 'vue'

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const integer = (value: string) => Number(value.replace(/\s/g, ''))
export const optional = (value: string) => value.trim() || undefined

export function useAdminValidation<T extends Record<string, string>>(values: T) {
  const touched = shallowReactive(new Set<keyof T>())
  const submitted = ref(false)
  const rules = new Map<keyof T, (value: string) => string>()

  function error(key: keyof T) {
    return touched.has(key) || submitted.value ? rules.get(key)?.(values[key]!.trim()) ?? '' : ''
  }

  return {
    rules,
    error,
    touch: (key: keyof T) => touched.add(key),
    valid() {
      submitted.value = true
      return [...rules.keys()].every(key => !error(key))
    },
    reset() {
      submitted.value = false
      touched.clear()
    },
  }
}

export function numberRule(minimum: number, required = true) {
  return (value: string) => {
    if (!value) return required ? 'Заполните поле.' : ''
    const number = integer(value)
    return Number.isInteger(number) && number >= minimum && number <= 2147483647
      ? ''
      : `Введите целое число от ${minimum} до 2 147 483 647.`
  }
}
