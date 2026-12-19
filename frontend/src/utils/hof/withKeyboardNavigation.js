import { useCallback, useEffect, useRef } from 'react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function isEditableTarget(target) {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false
  }
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  )
}

export function handleKeyboardEvent(
  event,
  {
    onNext,
    onPrev,
    onClose,
    isRtl = false,
    trapFocusRef = null,
    preventDefaultOnEscape = true,
  } = {},
) {
  if (!event) return

  if (event.key === 'Escape' && typeof onClose === 'function') {
    if (preventDefaultOnEscape) event.preventDefault()
    onClose(event)
    return
  }

  if (event.key === 'Tab' && trapFocusRef?.current) {
    const panel = trapFocusRef.current
    const focusable = Array.from(panel.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
      (element) =>
        element.getAttribute('aria-hidden') !== 'true' &&
        element.offsetParent !== null,
    )
    if (focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const active = document.activeElement
    const focusOutside = !panel.contains(active)
    if (event.shiftKey && (active === first || focusOutside)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && (active === last || focusOutside)) {
      event.preventDefault()
      first.focus()
    }
    return
  }

  if (
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') ||
    isEditableTarget(event.target)
  ) {
    return
  }

  const isNextPage = isRtl ? event.key === 'ArrowLeft' : event.key === 'ArrowRight'
  const handler = isNextPage ? onNext : onPrev
  if (typeof handler !== 'function') return
  event.preventDefault()
  handler(event)
}

export function withKeyboardNavigation(options = {}) {
  return (event) => handleKeyboardEvent(event, options)
}

export function useKeyboardNavigation({
  enabled = true,
  target = 'document',
  capture = false,
  onNext,
  onPrev,
  onClose,
  isRtl = false,
  trapFocusRef = null,
  preventDefaultOnEscape = true,
} = {}) {
  const optionsRef = useRef({
    onNext,
    onPrev,
    onClose,
    isRtl,
    trapFocusRef,
    preventDefaultOnEscape,
  })

  useEffect(() => {
    optionsRef.current = {
      onNext,
      onPrev,
      onClose,
      isRtl,
      trapFocusRef,
      preventDefaultOnEscape,
    }
  }, [onNext, onPrev, onClose, isRtl, trapFocusRef, preventDefaultOnEscape])

  useEffect(() => {
    if (!enabled) return undefined
    const eventTarget =
      target === 'window' ? window : target === 'document' ? document : target
    if (!eventTarget?.addEventListener) return undefined
    const listener = (event) => handleKeyboardEvent(event, optionsRef.current)
    eventTarget.addEventListener('keydown', listener, capture)
    return () => eventTarget.removeEventListener('keydown', listener, capture)
  }, [enabled, target, capture])

  return useCallback((event) => handleKeyboardEvent(event, optionsRef.current), [])
}

export default withKeyboardNavigation
