import { useEffect, useRef, useState, useCallback } from 'react'
import { CloudSun, Route as RouteIcon, Send, Loader2, RotateCcw } from 'lucide-react'
import VaultGuideHeader from '../components/layout/VaultGuideHeader'
import WeatherCard from '../components/travel/WeatherCard'
import RouteCard from '../components/travel/RouteCard'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition'
import { getLanguage, LANGUAGES } from '../utils/constants'
import bishnupurBackground from '../assets/Bishnupur, West Bengal.jpg'

const TAB_LANGUAGES = [...LANGUAGES].sort((a, b) => (a.code === 'en' ? -1 : b.code === 'en' ? 1 : 0))

const QUICK_PROMPTS = {
  en: { weather: "What's the weather for my trip?", route: 'How far is my destination?' },
  hi: { weather: 'मेरी यात्रा के लिए मौसम कैसा रहेगा?', route: 'मेरी मंज़िल कितनी दूर है?' },
  bn: { weather: 'আমার যাত্রার জন্য আবহাওয়া কেমন থাকবে?', route: 'আমার গন্তব্য কত দূরে?' },
  ne: { weather: 'मेरो यात्राको लागि मौसम कस्तो हुन्छ?', route: 'मेरो गन्तव्य कति टाढा छ?' },
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

function AlpanaPetals({ color1, color2, size = 120 }) {
  const c = size / 2
  const r = size * 0.28
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}
      style={{ position: 'absolute', pointerEvents: 'none', opacity: 0.55 }}
      aria-hidden="true">
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => (
        <ellipse key={i} cx={c} cy={c} rx={size * 0.055} ry={size * 0.14}
          fill="none"
          stroke={i % 2 === 0 ? color1 : color2}
          strokeWidth="1.4"
          transform={`rotate(${deg} ${c} ${c}) translate(0 ${-r})`} />
      ))}
      <circle cx={c} cy={c} r={r - 2}
        fill="none" stroke={color1} strokeWidth="0.8" strokeDasharray="3 4" strokeOpacity="0.4" />
    </svg>
  )
}

function formatDate(iso) {
  if (!iso) return ''
  try {
    return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  } catch {
    return iso
  }
}

async function postTravel(path, body) {
  const response = await fetch(`${API_BASE}/api/travel/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok && data.type !== 'error') {
    throw new Error(data.error || 'The travel assistant is temporarily unavailable.')
  }
  return data
}

const makeSessionId = () => `trip_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

export default function TravelAssistant() {
  const [sessionId, setSessionId] = useState(makeSessionId)
  const [messages, setMessages] = useState([])
  const [inputText, setInputText] = useState('')
  const [language, setLanguage] = useState('en')
  const [trip, setTrip] = useState(null)
  const [actions, setActions] = useState([])
  const [busy, setBusy] = useState(false)
  const [loadingAction, setLoadingAction] = useState(null)
  const messagesEndRef = useRef(null)

  const { isListening, isRecording, isTranscribing, startListening, stopListening, resetTranscript, isSupported, error: speechError } = useSpeechRecognition()

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, trip, loadingAction])

  const addMessage = useCallback((role, text) => {
    setMessages(prev => [...prev, { id: Date.now() + Math.random(), role, kind: 'text', text }])
  }, [])

  const addResultCard = useCallback((action, data, explanation) => {
    setMessages(prev => [...prev, { id: Date.now() + Math.random(), role: 'assistant', kind: action, data, explanation }])
  }, [])

  const sendMessage = useCallback(async (text) => {
    const content = text.trim()
    if (!content || busy) return
    setBusy(true)
    setInputText('')
    addMessage('user', content)
    setTrip(null)
    setActions([])
    try {
      const result = await postTravel('message', { session_id: sessionId, message: content })
      if (result.language) setLanguage(result.language)

      if (result.type === 'clarification' || result.type === 'error') {
        addMessage('assistant', result.message)
      } else if (result.type === 'trip_ready') {
        setTrip(result.trip)
        setActions(result.actions || [])
      } else if (result.type === 'result') {
        addResultCard(result.action, result.data, result.explanation)
      }
    } catch (err) {
      addMessage('assistant', err.message || 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }, [busy, sessionId, addMessage, addResultCard])

  const runAction = useCallback(async (action) => {
    if (loadingAction) return
    setLoadingAction(action)
    try {
      const result = await postTravel('action', { session_id: sessionId, action })
      if (result.language) setLanguage(result.language)
      if (result.type === 'result') {
        addResultCard(result.action, result.data, result.explanation)
      } else {
        addMessage('assistant', result.message || 'Something went wrong. Please try again.')
      }
    } catch (err) {
      addMessage('assistant', err.message || 'Something went wrong. Please try again.')
    } finally {
      setLoadingAction(null)
    }
  }, [loadingAction, sessionId, addMessage, addResultCard])

  const resetChat = useCallback(() => {
    if (isListening || isRecording) stopListening()
    resetTranscript()
    setMessages([])
    setInputText('')
    setTrip(null)
    setActions([])
    setLoadingAction(null)
    setBusy(false)
    setSessionId(makeSessionId())
  }, [isListening, isRecording, stopListening, resetTranscript])

  const handleMicClick = () => {
    if (isListening || isRecording) { stopListening(); return }
    if (isTranscribing) return
    resetTranscript()
    startListening(language, (text) => { if (text?.trim()) sendMessage(text) }, { speakerId: 'main', mode: 'normal' })
  }

  const micActive = isListening || isRecording
  const langData = getLanguage(language)

  return (
    <main className="tr-page assistant-page">
      <div className="pb-bg" aria-hidden="true">
        <img src={bishnupurBackground} alt="" />
        <div className="pb-bg-overlay pb-bg-overlay--overcast" />
      </div>

      <div className="tr-content assistant-content">
        <VaultGuideHeader backTo="/" />

        {/* ── Hero banner ── */}
        <div className="assistant-guide" style={{
          background: 'linear-gradient(135deg, rgba(14,90,80,0.9), rgba(20,50,70,0.9))',
          borderRadius: 16, padding: '18px 18px 20px', marginTop: 10, marginBottom: 14,
          color: '#F4EDE1',
        }}>
          <span style={{ fontSize: 11, letterSpacing: '0.08em', fontWeight: 700, opacity: 0.75, textTransform: 'uppercase' }}>
            Conversation Guide
          </span>
          <h1 style={{ fontSize: 21, fontWeight: 800, margin: '4px 0 6px' }}>Ask before you go</h1>
          <p style={{ fontSize: 13, opacity: 0.85, margin: 0, lineHeight: 1.4 }}>
            Weather and road routes, in four languages.
          </p>
        </div>

        {/* ── Language tabs ── */}
        <div className="assistant-languages" style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
          {TAB_LANGUAGES.map(l => {
            const active = l.code === language
            return (
              <button
                key={l.code}
                onClick={() => setLanguage(l.code)}
                style={{
                  flex: '1 1 0', padding: '9px 8px', borderRadius: 10,
                  border: active ? 'none' : '1px solid var(--border)',
                  background: active ? '#17695F' : 'rgba(8,20,28,0.58)',
                  color: active ? '#fff' : 'var(--text-secondary)',
                  fontWeight: 600, fontSize: 13, cursor: 'pointer',
                }}
              >
                {l.code === 'en' ? 'ENG' : l.nativeName}
              </button>
            )
          })}
        </div>

        <div className="assistant-conversation-heading" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>Conversation</span>
          <button
            onClick={resetChat}
            disabled={busy || Boolean(loadingAction)}
            aria-label="Start a new conversation"
            title="Start a new conversation"
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '6px 10px', borderRadius: 8,
              border: '1px solid var(--border)', background: 'transparent',
              color: 'var(--text-secondary)', fontSize: 12, fontWeight: 600,
              cursor: busy || loadingAction ? 'not-allowed' : 'pointer',
              opacity: busy || loadingAction ? 0.5 : 1,
            }}
          >
            <RotateCcw size={13} /> New chat
          </button>
        </div>

        <div
          className="tr-card assistant-chatbox"
          style={{
            display: 'flex', flexDirection: 'column', gap: 12, padding: 16,
            height: 'clamp(280px, 46vh, 460px)', overflowY: 'auto', WebkitOverflowScrolling: 'touch',
            overscrollBehavior: 'contain',
          }}
        >
          {messages.length === 0 && !trip && (
            <p style={{ textAlign: 'center', color: 'var(--text-muted)', margin: 'auto' }}>
              Hi, I'm your KothaSetu travel guide. Ask me about routes or weather for your trip.
            </p>
          )}

          {messages.map(msg => {
            if (msg.kind === 'weather') {
              return (
                <div key={msg.id} style={{ alignSelf: 'flex-start' }}>
                  <WeatherCard data={msg.data} explanation={msg.explanation} language={language} />
                </div>
              )
            }
            if (msg.kind === 'route') {
              return (
                <div key={msg.id} style={{ alignSelf: 'flex-start' }}>
                  <RouteCard data={msg.data} explanation={msg.explanation} language={language} />
                </div>
              )
            }
            return (
              <div key={msg.id} style={{
                alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '85%',
                background: msg.role === 'user' ? 'rgba(23,105,95,0.32)' : 'rgba(255,255,255,0.09)',
                border: '1px solid var(--border)',
                borderRadius: 12,
                padding: '8px 12px',
                color: 'var(--text-primary)',
              }}>
                {msg.text}
              </div>
            )
          })}

          {trip && (
            <div style={{ border: '1px solid var(--border)', borderRadius: 14, padding: 16, textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)' }}>
                {trip.origin} → {trip.destination}
              </div>
              <div style={{ color: 'var(--text-muted)', marginBottom: 14 }}>{formatDate(trip.date)}</div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                {actions.includes('weather') && (
                  <button
                    onClick={() => runAction('weather')}
                    disabled={Boolean(loadingAction)}
                    style={actionButtonStyle}
                  >
                    {loadingAction === 'weather' ? <Loader2 size={16} className="spin" /> : <CloudSun size={16} />}
                    {loadingAction === 'weather' ? 'Checking weather…' : 'Weather & Travel Tips'}
                  </button>
                )}
                {actions.includes('route') && (
                  <button
                    onClick={() => runAction('route')}
                    disabled={Boolean(loadingAction)}
                    style={actionButtonStyle}
                  >
                    {loadingAction === 'route' ? <Loader2 size={16} className="spin" /> : <RouteIcon size={16} />}
                    {loadingAction === 'route' ? 'Calculating route…' : 'Route Distance & Travel Time'}
                  </button>
                )}
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {speechError && <p className="tr-mic-warn" style={{ textAlign: 'center', marginTop: 8 }}>{speechError}</p>}

        {!trip && (
          <div className="assistant-quick-prompts" style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <button
              onClick={() => sendMessage(QUICK_PROMPTS[language]?.weather || QUICK_PROMPTS.en.weather)}
              disabled={busy}
              style={chipStyle}
            >
              Weather help
            </button>
            <button
              onClick={() => sendMessage(QUICK_PROMPTS[language]?.route || QUICK_PROMPTS.en.route)}
              disabled={busy}
              style={chipStyle}
            >
              Route help
            </button>
          </div>
        )}

        <div className="assistant-composer" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 14 }}>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {!micActive && isSupported && <AlpanaPetals color1="#2D998B" color2="#D5B56B" size={70} />}
            <button
              className={`cv-mic-btn ${micActive ? 'active' : ''}`}
              style={{ '--mc': '#17695F', width: 48, height: 48, opacity: !isSupported ? 0.45 : 1, cursor: !isSupported ? 'not-allowed' : 'pointer' }}
              onClick={handleMicClick}
              disabled={!isSupported || isTranscribing || busy}
              aria-label={micActive ? 'Stop voice input' : 'Start voice input'}
            >
              <svg width="18" height="22" viewBox="0 0 26 32" fill="none" aria-hidden="true">
                <rect x="8" y="1" width="10" height="16" rx="5" fill="white" fillOpacity="0.92" />
                <path d="M3 14C3 20.627 8.373 26 13 26C17.627 26 23 20.627 23 14"
                  stroke="white" strokeWidth="2" strokeLinecap="round" fill="none" strokeOpacity="0.9" />
                <line x1="13" y1="26" x2="13" y2="31" stroke="white" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.8" />
                <line x1="8" y1="31" x2="18" y2="31" stroke="white" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.8" />
                <circle cx="13" cy="9" r="2" fill="#17695F" />
              </svg>
            </button>
          </div>

          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') sendMessage(inputText) }}
            placeholder={`Type in ${langData.name}…`}
            disabled={busy}
            style={{
              flex: 1, padding: '12px 14px', borderRadius: 10,
              border: '1px solid var(--border)', background: 'var(--bg-secondary, transparent)',
              color: 'var(--text-primary)', fontSize: 15,
            }}
          />

          <button
            onClick={() => sendMessage(inputText)}
            disabled={busy || !inputText.trim()}
            aria-label="Send"
            style={{
              width: 44, height: 44, borderRadius: 10, border: 'none',
              background: '#17695F', color: 'white', display: 'flex',
              alignItems: 'center', justifyContent: 'center',
              cursor: busy || !inputText.trim() ? 'not-allowed' : 'pointer',
              opacity: busy || !inputText.trim() ? 0.5 : 1,
            }}
          >
            {busy ? <Loader2 size={18} className="spin" /> : <Send size={18} />}
          </button>
        </div>
      </div>

      <style>{`
        .spin { animation: travel-spin 1s linear infinite; }
        @keyframes travel-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </main>
  )
}

const actionButtonStyle = {
  display: 'flex', alignItems: 'center', gap: 8,
  padding: '10px 16px', borderRadius: 10,
  border: '1px solid var(--border)', background: 'rgba(23,105,95,0.28)',
  color: 'var(--text-primary)', fontSize: 14, fontWeight: 600,
  cursor: 'pointer',
}

const chipStyle = {
  padding: '8px 14px', borderRadius: 999,
  border: '1px solid var(--border)', background: 'transparent',
  color: 'var(--text-secondary)', fontSize: 13, fontWeight: 600,
  cursor: 'pointer',
}
