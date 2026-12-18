/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

const STORAGE_KEY = 'folio-accessibility-settings'

const AccessibilityContext = createContext(null)

const DEFAULT_SETTINGS = {
  fontScale: 100,
  highContrast: false,
  dyslexicFont: false,
}

function loadSettings() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SETTINGS
    const parsed = JSON.parse(raw)
    return {
      fontScale: Math.min(150, Math.max(100, Number(parsed.fontScale) || 100)),
      highContrast: Boolean(parsed.highContrast),
      dyslexicFont: Boolean(parsed.dyslexicFont),
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function AccessibilityProvider({ children }) {
  const [settings, setSettings] = useState(loadSettings)

  useEffect(() => {
    const body = document.body
    for (let scale = 110; scale <= 150; scale += 10) {
      body.classList.remove(`scale-${scale}`)
    }
    if (settings.fontScale !== 100) {
      body.classList.add(`scale-${settings.fontScale}`)
    }
    body.classList.toggle('high-contrast', settings.highContrast)
    body.classList.toggle('dyslexic-font', settings.dyslexicFont)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      /* localStorage unavailable — settings stay in memory only */
    }
  }, [settings])

  const setFontScale = useCallback((value) => {
    const next = Math.min(150, Math.max(100, Math.round(value / 10) * 10))
    setSettings((prev) => ({ ...prev, fontScale: next }))
  }, [])

  const increaseFont = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      fontScale: Math.min(150, prev.fontScale + 10),
    }))
  }, [])

  const decreaseFont = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      fontScale: Math.max(100, prev.fontScale - 10),
    }))
  }, [])

  const toggleHighContrast = useCallback(() => {
    setSettings((prev) => ({ ...prev, highContrast: !prev.highContrast }))
  }, [])

  const toggleDyslexicFont = useCallback(() => {
    setSettings((prev) => ({ ...prev, dyslexicFont: !prev.dyslexicFont }))
  }, [])

  const value = useMemo(
    () => ({
      ...settings,
      setFontScale,
      increaseFont,
      decreaseFont,
      toggleHighContrast,
      toggleDyslexicFont,
    }),
    [settings, setFontScale, increaseFont, decreaseFont, toggleHighContrast, toggleDyslexicFont],
  )

  return <AccessibilityContext.Provider value={value}>{children}</AccessibilityContext.Provider>
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext)
  if (!context) {
    throw new Error('useAccessibility must be used within AccessibilityProvider')
  }
  return context
}
