import { useCallback, useEffect, useRef, useState } from 'react'

export default function useTextToSpeech({
  text = '',
  lang = 'ar-SA',
  rate = 1,
  onStart,
  onEnd,
  onError,
} = {}) {
  const supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  const [isSpeaking, setIsSpeaking] = useState(false)
  const utteranceRef = useRef(null)
  const callbacksRef = useRef({ onStart, onEnd, onError })

  useEffect(() => {
    callbacksRef.current = { onStart, onEnd, onError }
  }, [onStart, onEnd, onError])

  const stop = useCallback(() => {
    if (supported) window.speechSynthesis.cancel()
    utteranceRef.current = null
    setIsSpeaking(false)
  }, [supported])

  const start = useCallback(() => {
    if (!supported) return false
    const value = String(text || '').trim()
    if (!value) return false
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(value)
    utterance.lang = lang
    utterance.rate = Number(rate) || 1
    utterance.onend = () => {
      utteranceRef.current = null
      setIsSpeaking(false)
      callbacksRef.current.onEnd?.()
    }
    utterance.onerror = () => {
      utteranceRef.current = null
      setIsSpeaking(false)
      callbacksRef.current.onError?.()
    }
    utteranceRef.current = utterance
    window.speechSynthesis.speak(utterance)
    setIsSpeaking(true)
    callbacksRef.current.onStart?.()
    return true
  }, [supported, text, lang, rate])

  useEffect(() => {
    return () => {
      if (supported) window.speechSynthesis.cancel()
      utteranceRef.current = null
    }
  }, [supported])

  return { isSupported: supported, isSpeaking, start, stop }
}
