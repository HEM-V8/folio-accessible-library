/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

const STORAGE_KEY = 'folio-accessibility-settings'

const AccessibilityContext = createContext(null)

const MIN_FONT_SCALE = 90
const MAX_FONT_SCALE = 150
const FONT_SCALE_STEP = 10

const DEFAULT_SETTINGS = {
  fontScale: 100,
  highContrast: false,
  dyslexicFont: false,
}

function clampFontScale(value) {
  return Math.min(
    MAX_FONT_SCALE,
    Math.max(MIN_FONT_SCALE, Math.round((Number(value) || 100) / FONT_SCALE_STEP) * FONT_SCALE_STEP),
  )
}

function loadSettings() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SETTINGS
    const parsed = JSON.parse(raw)
    return {
      fontScale: clampFontScale(parsed.fontScale),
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
    const root = document.documentElement
    const body = document.body
    root.style.setProperty('--folio-font-scale', String(settings.fontScale / 100))
    for (let scale = MIN_FONT_SCALE; scale <= MAX_FONT_SCALE; scale += FONT_SCALE_STEP) {
      body.classList.remove(`scale-${scale}`)
    }
    if (settings.fontScale !== 100) {
      body.classList.add(`scale-${settings.fontScale}`)
    }
    body.classList.toggle('high-contrast', settings.highContrast)
    body.classList.toggle('comfort-dark', settings.highContrast)
    body.classList.toggle('dyslexic-font', settings.dyslexicFont)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      /* localStorage unavailable — settings stay in memory only */
    }
  }, [settings])

  const setFontScale = useCallback((value) => {
    setSettings((prev) => ({ ...prev, fontScale: clampFontScale(value) }))
  }, [])

  const increaseFont = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      fontScale: Math.min(MAX_FONT_SCALE, prev.fontScale + FONT_SCALE_STEP),
    }))
  }, [])

  const decreaseFont = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      fontScale: Math.max(MIN_FONT_SCALE, prev.fontScale - FONT_SCALE_STEP),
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
