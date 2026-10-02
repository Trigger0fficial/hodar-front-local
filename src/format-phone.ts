const RU_LIMIT = 11
const INTL_LIMIT = 15

export function phoneDigits(raw: string) {
  let digits = raw.replace(/\D/g, '')
  if (digits.startsWith('8')) {
    digits = `7${digits.slice(1)}`
  }
  return digits
}

export function phoneDigitLimit(digits: string) {
  if (!digits || digits.startsWith('7')) {
    return RU_LIMIT
  }
  return INTL_LIMIT
}

export function formatPhone(raw: string) {
  const digits = phoneDigits(raw).slice(0, phoneDigitLimit(phoneDigits(raw)))
  if (!digits) {
    return ''
  }

  if (!digits.startsWith('7')) {
    return `+${digits}`
  }

  const local = digits.slice(1)
  let result = '+7'
  if (local.length > 0) {
    result += ` (${local.slice(0, 3)}`
  }
  if (local.length >= 3) {
    result += ')'
  }
  if (local.length > 3) {
    result += ` ${local.slice(3, 6)}`
  }
  if (local.length > 6) {
    result += `-${local.slice(6, 8)}`
  }
  if (local.length > 8) {
    result += `-${local.slice(8, 10)}`
  }
  return result
}

export function digitIndexBefore(value: string, caret: number) {
  return phoneDigits(value.slice(0, Math.max(0, caret))).length
}

export function caretAfterDigit(formatted: string, digitIndex: number) {
  if (digitIndex <= 0) {
    const plus = formatted.indexOf('+')
    return plus === -1 ? 0 : plus + 1
  }

  let seen = 0
  for (let index = 0; index < formatted.length; index += 1) {
    if (/\d/.test(formatted[index])) {
      seen += 1
      if (seen === digitIndex) {
        let caret = index + 1
        if (formatted[caret] === ')') {
          caret += 1
          if (formatted[caret] === ' ') {
            caret += 1
          }
        }
        return caret
      }
    }
  }

  return formatted.length
}

function firstDiff(left: string, right: string) {
  const length = Math.min(left.length, right.length)
  for (let index = 0; index < length; index += 1) {
    if (left[index] !== right[index]) {
      return index
    }
  }
  return length
}

export function resolvePhoneInput(previous: string, raw: string, caret: number) {
  const prevDigits = phoneDigits(previous)
  let nextDigits = phoneDigits(raw)
  let digitCaret = digitIndexBefore(raw, caret)

  if (
    nextDigits.length === prevDigits.length + 1 &&
    prevDigits.length >= phoneDigitLimit(prevDigits)
  ) {
    const at = firstDiff(prevDigits, nextDigits)
    if (at >= prevDigits.length) {
      nextDigits = prevDigits
      digitCaret = prevDigits.length
    } else {
      nextDigits = `${prevDigits.slice(0, at)}${nextDigits[at]}${prevDigits.slice(at + 1)}`
      digitCaret = at + 1
    }
  } else if (nextDigits === prevDigits) {
    digitCaret = Math.min(digitCaret, prevDigits.length)
  } else {
    nextDigits = nextDigits.slice(0, phoneDigitLimit(nextDigits))
    digitCaret = Math.min(digitCaret, nextDigits.length)
  }

  const text = formatPhone(nextDigits)
  return {
    text,
    caret: caretAfterDigit(text, digitCaret),
  }
}
