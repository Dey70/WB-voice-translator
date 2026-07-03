import { useState, useRef, useCallback, useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { SpeechRecognition } from '@capacitor-community/speech-recognition'
import { platformServices } from '../services/platform/platformAdapter'

const LANG_CODES = {
  bn: 'bn-IN',
  ne: 'ne-NP',
  hi: 'hi-IN',
  en: 'en-IN',
}

const isNative = () => Capacitor.isNativePlatform()
const NATIVE_MICROPHONE_PERMISSION_ERROR = 'Microphone access is blocked. Open KothaSetu in your device settings and allow microphone access.'
const SAFARI_MICROPHONE_PERMISSION_ERROR = 'Microphone access is blocked. Open iPhone Settings > Safari > Microphone and set it to Ask or Allow, then refresh this page. You can also use Safari’s website settings for this site and allow microphone access.'

const getNativeErrorMessage = (error) => {
  if (error === 'no-speech')                      return 'No speech detected. Move closer to the microphone and try again.'
  if (error === 'audio-capture')                  return 'No microphone was found. Check your device microphone.'
  if (error === 'not-allowed' ||
      error === 'service-not-allowed' ||
      error === 'denied' ||
      error === 'missing permission' ||
      error === 'insufficient permissions')       return NATIVE_MICROPHONE_PERMISSION_ERROR
  if (error === 'network')                        return 'Speech recognition needs a stable connection on this device.'
  if (error === 'language-not-supported')         return 'This spoken language is not supported on your device.'
  return 'Speech could not be recognized. Please try again or type the message.'
}

const getMediaErrorMessage = (error, isIOS) => {
  switch (error?.name) {
    case 'NotAllowedError': return isIOS ? SAFARI_MICROPHONE_PERMISSION_ERROR : 'Microphone access was denied. Allow microphone access in this site’s browser settings, then refresh the page.'
    case 'NotFoundError': return 'No microphone was found on this device.'
    case 'NotReadableError': return 'The microphone is busy or unavailable. Close other apps using it and try again.'
    case 'SecurityError': return 'Microphone access is blocked by the browser or an insecure connection. Open this site over HTTPS.'
    case 'OverconstrainedError': return 'This device cannot satisfy the requested microphone settings.'
    case 'AbortError': return 'Microphone access was interrupted. Tap the microphone and try again.'
    default: return 'The microphone could not be opened. Check Safari’s microphone setting and try again.'
  }
}

const getWebRecognitionError = (error, microphoneAllowed) => {
  if ((error === 'not-allowed' || error === 'service-not-allowed') && microphoneAllowed)
    return 'Microphone permission is allowed, but Safari speech recognition failed. Please type your sentence or refresh Safari and try again.'
  if (error === 'not-allowed' || error === 'service-not-allowed') return SAFARI_MICROPHONE_PERMISSION_ERROR
  if (error === 'no-speech') return 'No speech detected. Move closer to the microphone and try again.'
  if (error === 'audio-capture') return 'Safari could not capture microphone audio. Close other apps using the microphone and try again.'
  if (error === 'network') return 'Speech recognition needs a stable connection on this device.'
  if (error === 'language-not-supported') return 'This spoken language is not supported on this device. Please type instead.'
  return 'Safari speech recognition failed. Please type your sentence or refresh and try again.'
}

// ─── Native (Capacitor) implementation ───────────────────────────────────────

function useNativeSpeechRecognition() {
  const [interimText,  setInterimText]  = useState('')
  const [isListening,  setIsListening]  = useState(false)
  const [error,        setError]        = useState(null)

  const mountedRef         = useRef(true)
  const sessionRef         = useRef(0)
  const callbackRef        = useRef(null)
  // Ref so the listeningState closure always reads the LATEST text — never stale
  const latestTextRef      = useRef('')
  const stateListenerRef   = useRef(null)

  const removeListeners = useCallback(() => {
    stateListenerRef.current?.remove()
    stateListenerRef.current   = null
  }, [])

  const resetTranscript = useCallback(() => {
    latestTextRef.current = ''
    setInterimText('')
  }, [])

  const stopListening = useCallback(async () => {
    // Increment session so the listeningState handler knows it's a manual stop
    sessionRef.current += 1
    removeListeners()
    // The Android community plugin does not resolve stop(); do not await it.
    SpeechRecognition.stop().catch(() => {})
    if (mountedRef.current) {
      setIsListening(false)
      setInterimText('')
    }
  }, [removeListeners])

  const startListening = useCallback(async (langCode, onResultCallback) => {
    if (!mountedRef.current) return false

    // 1. Reuse an existing grant before opening a permission request.
    try {
      let permission = await SpeechRecognition.checkPermissions()
      if (permission.speechRecognition !== 'granted') {
        permission = await SpeechRecognition.requestPermissions()
      }
      if (permission.speechRecognition !== 'granted') {
        setError(NATIVE_MICROPHONE_PERMISSION_ERROR)
        return false
      }
    } catch (permissionError) {
      setError(getNativeErrorMessage(permissionError?.message?.toLowerCase() || 'denied'))
      return false
    }

    const availability = await SpeechRecognition.available().catch(() => ({ available: false }))
    if (!availability.available) {
      setError('Speech recognition is unavailable on this device. Install or enable the Google speech service, then try again.')
      return false
    }

    // 2. Start new session
    sessionRef.current += 1
    const sessionId       = sessionRef.current
    callbackRef.current   = onResultCallback || null
    latestTextRef.current = ''
    const isCurrent       = () => mountedRef.current && sessionRef.current === sessionId

    // 3. Clean up any previous session
    removeListeners()
    SpeechRecognition.stop().catch(() => {})

    setError(null)
    setInterimText('')

    // 4. Track listening state. Final text comes from start() so Android's
    // onEndOfSpeech event cannot truncate a later final recognition result.
    stateListenerRef.current = await SpeechRecognition.addListener(
      'listeningState',
      ({ status }) => {
        if (!isCurrent()) return
        setIsListening(status === 'started')
      }
    )

    // 5. Wait for Android's final recognition result instead of treating a
    // partial result as final when onEndOfSpeech fires.
    setIsListening(true)
    try {
      const { matches = [] } = await SpeechRecognition.start({
        language:       LANG_CODES[langCode] ?? langCode,
        maxResults:     3,
        partialResults: false,
        popup:          false,
      })
      if (!isCurrent()) return false
      const final = matches[0]?.trim() ?? ''
      latestTextRef.current = final
      setInterimText(final)
      setIsListening(false)
      removeListeners()
      if (final) callbackRef.current?.(final)
      else setError('No speech was captured. Tap the microphone and try again.')
    } catch (err) {
      if (isCurrent()) {
        removeListeners()
        setError(getNativeErrorMessage(err?.message?.toLowerCase() ?? ''))
        setIsListening(false)
      }
      return false
    }

    return true
  }, [removeListeners])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      sessionRef.current += 1
      removeListeners()
      SpeechRecognition.stop().catch(() => {})
    }
  }, [removeListeners])

  useEffect(() => platformServices.lifecycle.subscribe(({ active }) => {
    if (!active) stopListening()
  }), [stopListening])

  return {
    transcript:    interimText,
    interimText,
    isListening,
    error,
    isSupported:   true,
    isIOS:         Capacitor.getPlatform() === 'ios',
    startListening,
    stopListening,
    resetTranscript,
  }
}

// ─── Web (browser) implementation — unchanged ─────────────────────────────────

const getIsIOS = () => /iPad|iPhone|iPod/.test(platformServices.runtime.getUserAgent())
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

function useWebSpeechRecognition() {
  const [transcript,  setTranscript]  = useState('')
  const [interimText, setInterimText] = useState('')
  const [isListening, setIsListening] = useState(false)
  const [error,       setError]       = useState(null)

  const recognitionRef      = useRef(null)
  const startTimerRef       = useRef(null)
  const sessionRef          = useRef(0)
  const manualStopRef       = useRef(false)
  const finalResultsRef     = useRef(new Map())
  const interimRef          = useRef('')
  const callbackRef         = useRef(null)
  const lastDeliveredRef    = useRef('')
  const recognitionErrorRef = useRef(false)
  const microphoneAllowedRef = useRef(false)
  const diagnosticsLoggedRef = useRef(false)
  const startingRef         = useRef(false)
  const mountedRef          = useRef(true)

  const WebSpeechRecognition = platformServices.speechRecognition.getConstructor()
  const isSupported          = Boolean(WebSpeechRecognition)
  const isIOS                = getIsIOS()

  const clearStartTimer = useCallback(() => {
    if (startTimerRef.current) { clearTimeout(startTimerRef.current); startTimerRef.current = null }
  }, [])

  const disposeRecognition = useCallback((method = 'abort') => {
    clearStartTimer()
    const r = recognitionRef.current
    recognitionRef.current = null
    if (!r) return
    r.onstart = null; r.onresult = null; r.onerror = null; r.onend = null
    try { r[method]?.() } catch { /* already stopped */ }
  }, [clearStartTimer])

  const resetTranscript = useCallback(() => {
    setTranscript(''); setInterimText('')
    finalResultsRef.current = new Map(); interimRef.current = ''
  }, [])

  const stopListening = useCallback(() => {
    manualStopRef.current = true
    clearStartTimer()
    const r = recognitionRef.current
    if (r) { try { r.stop() } catch { disposeRecognition() } }
    if (mountedRef.current) setIsListening(false)
  }, [clearStartTimer, disposeRecognition])

  const startListening = useCallback(async (langCode, onResultCallback) => {
    if (!WebSpeechRecognition) {
      setError('Voice recognition is not supported on this browser. Please type instead.')
      return false
    }
    if (recognitionRef.current || isListening || startingRef.current) return false
    startingRef.current = true

    if (!diagnosticsLoggedRef.current) {
      diagnosticsLoggedRef.current = true
      console.info('[KothaSetu speech diagnostics]', {
        userAgent: navigator.userAgent,
        secureContext: window.isSecureContext,
        mediaDevices: Boolean(navigator.mediaDevices),
        getUserMedia: Boolean(navigator.mediaDevices?.getUserMedia),
        SpeechRecognition: Boolean(window.SpeechRecognition),
        webkitSpeechRecognition: Boolean(window.webkitSpeechRecognition),
      })
    }

    if (!window.isSecureContext) {
      setError('Microphone access requires a secure HTTPS connection.')
      startingRef.current = false
      return false
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone access is unavailable in this browser. Please type instead.')
      startingRef.current = false
      return false
    }

    microphoneAllowedRef.current = false
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach(track => track.stop())
      microphoneAllowedRef.current = true
    } catch (mediaError) {
      console.error('[KothaSetu microphone error]', { name: mediaError?.name, message: mediaError?.message })
      if (mountedRef.current) setError(getMediaErrorMessage(mediaError, isIOS))
      startingRef.current = false
      return false
    }

    if (!mountedRef.current || recognitionRef.current || isListening) {
      startingRef.current = false
      return false
    }
    sessionRef.current += 1
    const sessionId = sessionRef.current
    manualStopRef.current = false
    callbackRef.current = onResultCallback || null
    lastDeliveredRef.current = ''
    recognitionErrorRef.current = false
    disposeRecognition()
    resetTranscript()
    setError(null)

    const r = new WebSpeechRecognition()
    recognitionRef.current = r
    r.lang            = LANG_CODES[langCode] || langCode
    r.continuous      = false
    r.interimResults  = true
    r.maxAlternatives = 1

    const isCurrent    = () => mountedRef.current && sessionRef.current === sessionId
    const compileFinal = () =>
      [...finalResultsRef.current.entries()].sort(([a], [b]) => a - b).map(([, v]) => v).join(' ').trim()
    const deliverText  = (text) => {
      if (!text || text === lastDeliveredRef.current) return
      lastDeliveredRef.current = text
      setTranscript(text)
      callbackRef.current?.(text)
    }

    r.onstart  = () => { if (!isCurrent()) return; setIsListening(true); setError(null) }
    r.onresult = (event) => {
      if (!isCurrent()) return
      const parts = []
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res  = event.results[i]
        const best = [...res].reduce((b, a) => (a.confidence || 0) > (b.confidence || 0) ? a : b, res[0])
        const text = best.transcript.trim()
        if (!text) continue
        if (res.isFinal) finalResultsRef.current.set(i, text)
        else             parts.push(text)
      }
      const finalText = compileFinal()
      const interim   = parts.join(' ').trim()
      interimRef.current = interim
      setInterimText(interim)
      if (finalText) deliverText(finalText)
    }
    r.onerror  = (event) => {
      if (!isCurrent() || event.error === 'aborted') return
      console.error('[KothaSetu recognition error]', { error: event.error, message: event.message || '' })
      recognitionErrorRef.current = true
      setError(getWebRecognitionError(event.error, microphoneAllowedRef.current))
      setIsListening(false)
    }
    r.onend    = () => {
      if (!isCurrent()) return
      recognitionRef.current = null
      let finalText = compileFinal()
      if (!finalText && interimRef.current && !manualStopRef.current) finalText = interimRef.current.trim()
      if (finalText) deliverText(finalText)
      else if (!manualStopRef.current && !recognitionErrorRef.current)
        setError('No speech was captured. Tap the microphone and try again.')
      interimRef.current = ''
      setInterimText('')
      setIsListening(false)
    }

    if (!isCurrent() || manualStopRef.current) {
      startingRef.current = false
      return false
    }
    try {
      r.start()
      startingRef.current = false
    } catch (startError) {
      recognitionRef.current = null
      startingRef.current = false
      console.error('[KothaSetu recognition start error]', { name: startError?.name, message: startError?.message })
      setError(startError?.name === 'InvalidStateError'
        ? 'Voice recognition is already active. Wait a moment and try again.'
        : 'Microphone permission is allowed, but Safari speech recognition failed. Please type your sentence or refresh Safari and try again.')
      setIsListening(false)
      return false
    }

    return true
  }, [WebSpeechRecognition, disposeRecognition, isIOS, isListening, resetTranscript])

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false; startingRef.current = false; sessionRef.current += 1; disposeRecognition() }
  }, [disposeRecognition])

  useEffect(() => platformServices.lifecycle.subscribe(({ active }) => {
    if (!active) stopListening()
  }), [stopListening])

  return { transcript, interimText, isListening, error, isSupported, isIOS, startListening, stopListening, resetTranscript }
}

// ─── Public hook — picks implementation at runtime ────────────────────────────
export function useSpeechRecognition() {
  const native = useNativeSpeechRecognition()
  const web    = useWebSpeechRecognition()
  return isNative() ? native : web
}
