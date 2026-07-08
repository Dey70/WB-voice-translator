import { useState, useRef, useCallback, useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { SpeechRecognition } from '@capacitor-community/speech-recognition'
import { platformServices } from '../services/platform/platformAdapter'
import { getLanguage } from '../utils/constants'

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
        language:       getLanguage(langCode).speechCode || langCode,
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
    isRecording: false,
    isTranscribing: false,
    speechStatus: isListening ? 'listening' : 'idle',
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
  const [isRecording, setIsRecording] = useState(false)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [speechStatus, setSpeechStatus] = useState('idle')
  const [activeSpeakerId, setActiveSpeakerId] = useState(null)
  const [activeLanguage, setActiveLanguage] = useState(null)
  const [error,       setError]       = useState(null)

  const recognitionRef      = useRef(null)
  const recognitionTimerRef = useRef(null)
  const recorderTimerRef    = useRef(null)
  const activeRecorderRef   = useRef(null)
  const activeStreamRef     = useRef(null)
  const chunksRef           = useRef([])
  const fallbackStartedRef  = useRef(false)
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

  const isSupported          = Boolean(window.MediaRecorder && navigator.mediaDevices?.getUserMedia)
  const isIOS                = getIsIOS()

  const clearTimers = useCallback(() => {
    if (recognitionTimerRef.current) clearTimeout(recognitionTimerRef.current)
    if (recorderTimerRef.current) clearTimeout(recorderTimerRef.current)
    recognitionTimerRef.current = null
    recorderTimerRef.current = null
  }, [])

  const stopStream = useCallback(() => {
    activeStreamRef.current?.getTracks().forEach(track => track.stop())
    activeStreamRef.current = null
  }, [])

  const disposeRecognition = useCallback((method = 'abort') => {
    if (recognitionTimerRef.current) clearTimeout(recognitionTimerRef.current)
    recognitionTimerRef.current = null
    const r = recognitionRef.current
    recognitionRef.current = null
    if (!r) return
    r.onstart = null; r.onresult = null; r.onerror = null; r.onend = null
    try { r[method]?.() } catch { /* already stopped */ }
  }, [])

  const resetTranscript = useCallback(() => {
    setTranscript(''); setInterimText('')
    finalResultsRef.current = new Map(); interimRef.current = ''
  }, [])

  const stopListening = useCallback(() => {
    manualStopRef.current = true
    if (recognitionTimerRef.current) clearTimeout(recognitionTimerRef.current)
    recognitionTimerRef.current = null
    const r = recognitionRef.current
    if (r) { try { r.stop() } catch { disposeRecognition() } }
    const recorder = activeRecorderRef.current
    if (recorder?.state === 'recording') recorder.stop()
    if (mountedRef.current) setIsListening(false)
  }, [disposeRecognition])

  const startListening = useCallback(async (langCode, onResultCallback, options = {}) => {
    if (!isSupported) {
      setError('Voice input is not supported on this browser. Please type instead.')
      return false
    }
    if (recognitionRef.current || activeRecorderRef.current || isListening || startingRef.current || isTranscribing) return false
    startingRef.current = true
    setSpeechStatus('requesting')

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
      activeStreamRef.current = stream
      microphoneAllowedRef.current = true
      console.info('[KothaSetu recorder] getUserMedia succeeded', {
        speakerId: options.speakerId || 'main', sourceLanguage: langCode,
        targetLanguage: options.targetLanguage || null, userAgent: navigator.userAgent,
      })
    } catch (mediaError) {
      console.error('[KothaSetu microphone error]', { name: mediaError?.name, message: mediaError?.message })
      if (mountedRef.current) setError(getMediaErrorMessage(mediaError, isIOS))
      startingRef.current = false
      setSpeechStatus('idle')
      return false
    }

    if (!mountedRef.current || recognitionRef.current || isListening) {
      startingRef.current = false
      return false
    }
    sessionRef.current += 1
    const sessionId = sessionRef.current
    const selectedLanguage = getLanguage(langCode).speechCode || langCode
    const speakerId = options.speakerId || 'main'
    const mode = options.mode || 'normal'
    const recordingStartedAt = Date.now()
    setActiveSpeakerId(speakerId)
    setActiveLanguage(langCode)
    manualStopRef.current = false
    callbackRef.current = onResultCallback || null
    lastDeliveredRef.current = ''
    recognitionErrorRef.current = false
    fallbackStartedRef.current = false
    disposeRecognition()
    resetTranscript()
    setError(null)

    const isCurrent = () => mountedRef.current && sessionRef.current === sessionId
    const deliverText = (text) => {
      const clean = String(text || '').trim()
      if (!clean || clean === lastDeliveredRef.current || !isCurrent()) return
      lastDeliveredRef.current = clean
      setTranscript(clean)
      callbackRef.current?.(clean)
    }

    const transcribeRecording = async (blob, language, mimeType) => {
      if (!isCurrent()) return
      setIsRecording(false)
      setIsTranscribing(true)
      setSpeechStatus('transcribing')
      try {
        if (!blob.size) throw new Error('No microphone audio was recorded.')
        const extension = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('aac') ? 'aac' : 'webm'
        const form = new FormData()
        form.append('audio', blob, `speech.${extension}`)
        form.append('language', language)
        form.append('sourceLanguage', langCode)
        form.append('speakerId', speakerId)
        form.append('mode', mode)
        form.append('durationMs', String(Date.now() - recordingStartedAt))
        console.info('[KothaSetu recorder] sending transcription request', { speakerId, language, mode, blobSize: blob.size })
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), 30000)
        let response
        try {
          response = await fetch('/api/transcribe', { method: 'POST', body: form, signal: controller.signal })
        } finally { clearTimeout(timeout) }
        const data = await response.json().catch(() => ({}))
        if (!response.ok || !data.text) throw new Error(data.error || 'Backup transcription failed.')
        console.info('[KothaSetu recorder] transcription received', { speakerId: data.speakerId || speakerId, text: data.text })
        deliverText(data.text)
        setError(null)
      } catch (transcriptionError) {
        console.error('[KothaSetu transcription error]', { name: transcriptionError?.name, message: transcriptionError?.message })
        setError(transcriptionError?.message === 'No microphone audio was recorded.'
          ? 'No audio was captured. Please try again.'
          : 'Could not convert speech to text. Please try again or type manually.')
      } finally {
        if (isCurrent()) {
          setIsTranscribing(false)
          setSpeechStatus('idle')
          setActiveSpeakerId(null)
          setActiveLanguage(null)
        }
      }
    }

    const startRecorderFallback = async (reason) => {
      if (!isCurrent() || fallbackStartedRef.current || manualStopRef.current) return false
      fallbackStartedRef.current = true
      if (recognitionTimerRef.current) clearTimeout(recognitionTimerRef.current)
      recognitionTimerRef.current = null
      disposeRecognition()
      setIsListening(false)
      setSpeechStatus('fallback')
      setError('Microphone is allowed, but iPhone Safari could not convert speech to text. Trying backup transcription…')
      try {
        if (!window.MediaRecorder) throw new Error('MediaRecorder is unavailable.')
        const stream = activeStreamRef.current || await navigator.mediaDevices.getUserMedia({ audio: true })
        if (!isCurrent()) { stream.getTracks().forEach(track => track.stop()); return false }
        activeStreamRef.current = stream
        const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac']
        const mimeType = candidates.find(type => MediaRecorder.isTypeSupported?.(type)) || ''
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
        activeRecorderRef.current = recorder
        chunksRef.current = []
        recorder.ondataavailable = event => { if (event.data?.size) chunksRef.current.push(event.data) }
        recorder.onerror = event => console.error('[KothaSetu recorder error]', event.error || event)
        recorder.onstop = () => {
          if (recorderTimerRef.current) clearTimeout(recorderTimerRef.current)
          recorderTimerRef.current = null
          activeRecorderRef.current = null
          stopStream()
          const actualType = recorder.mimeType || mimeType || 'application/octet-stream'
          const blob = new Blob(chunksRef.current, { type: actualType })
          chunksRef.current = []
          transcribeRecording(blob, selectedLanguage, actualType)
        }
        recorder.start(250)
        setIsRecording(true)
        setSpeechStatus('recording')
        setError(null)
        console.info('[KothaSetu recorder] started', { reason, speakerId, sourceLanguage: langCode, targetLanguage: options.targetLanguage || null, language: selectedLanguage, mimeType: recorder.mimeType || mimeType || 'browser-default' })
        recorderTimerRef.current = setTimeout(() => {
          if (recorder.state === 'recording') recorder.stop()
          setError('Recording stopped after max duration.')
        }, 30000)
        return true
      } catch (recordingError) {
        console.error('[KothaSetu recorder fallback error]', { name: recordingError?.name, message: recordingError?.message })
        stopStream()
        activeRecorderRef.current = null
        setIsRecording(false)
        setSpeechStatus('idle')
        setError('Could not start recording. Please retry.')
        return false
      }
    }

    // MediaRecorder is the production path on the web. Recognition support is
    // still reported in diagnostics, but it never controls an audio session.
    startingRef.current = false
    return startRecorderFallback(isIOS ? 'ios-recorder-primary' : 'recorder-primary')
  }, [disposeRecognition, isIOS, isListening, isSupported, isTranscribing, resetTranscript, stopStream])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false; startingRef.current = false; sessionRef.current += 1
      clearTimers(); disposeRecognition()
      const recorder = activeRecorderRef.current
      if (recorder?.state === 'recording') recorder.stop()
      activeRecorderRef.current = null
      stopStream()
    }
  }, [clearTimers, disposeRecognition, stopStream])

  useEffect(() => platformServices.lifecycle.subscribe(({ active }) => {
    if (!active) stopListening()
  }), [stopListening])

  return {
    transcript, interimText, isListening, isRecording, isTranscribing, speechStatus,
    activeSpeakerId, activeLanguage, error, isSupported, isIOS,
    startListening, startRecording: startListening, toggleRecording: startListening,
    stopListening, stopRecording: stopListening, cancelRecording: stopListening, resetTranscript,
  }
}

// ─── Public hook — picks implementation at runtime ────────────────────────────
export function useSpeechRecognition() {
  const native = useNativeSpeechRecognition()
  const web    = useWebSpeechRecognition()
  return isNative() ? native : web
}
