let input = null

export function registerInputProxy(node) {
  input = node
}

export function focusInputProxy() {
  if (!input || input.disabled) return false
  input.focus({ preventScroll: true })
  return document.activeElement === input
}

export function selectInputProxy(index) {
  if (!input || input.disabled) return false
  const caret = Math.max(0, Math.min(input.value.length, index))
  input.focus({ preventScroll: true })
  input.setSelectionRange(caret, caret)
  return document.activeElement === input
}

export function moveInputProxy(x, y) {
  if (!input || input.dataset.debug === 'true') return
  input.style.transform = `translate3d(${x}px, ${y}px, 0)`
}
