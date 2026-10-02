export function numericDigits(value: string) {
  return value.replace(/\D/g, '')
}

export function formatGrouped(value: string) {
  return numericDigits(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

export function digitIndexBefore(text: string, caret: number) {
  return numericDigits(text.slice(0, caret)).length
}

export function caretAfterDigits(text: string, count: number) {
  if (count <= 0) {
    return 0
  }
  let seen = 0
  for (let index = 0; index < text.length; index += 1) {
    if (/\d/.test(text[index] ?? '')) {
      seen += 1
      if (seen === count) {
        return index + 1
      }
    }
  }
  return text.length
}
