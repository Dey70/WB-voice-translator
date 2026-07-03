import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, X } from 'lucide-react'
import { useStoryPlayer } from '../../hooks/useStoryPlayer'
import StoryProgressBar from './StoryProgressBar'

const TAP_HOLD_MS = 180
const SWIPE_CLOSE_PX = 110

export default function StoryPlayer({ story, onClose }) {
  const slides = story.slides
  const durations = useMemo(() => slides.map((s) => s.duration ?? 5500), [slides])
  const { index, paused, next, prev, pause, resume } = useStoryPlayer(slides.length, { onComplete: onClose })

  const [loaded, setLoaded] = useState(() => new Set())
  const [dragY, setDragY] = useState(0)
  const [dragPhase, setDragPhase] = useState('idle') // 'idle' | 'dragging' | 'snapping'

  const gesture = useRef({ active: false, startX: 0, startY: 0, holdTimer: null, holding: false, swiping: false })

  // Preload the current slide plus the next two images.
  useEffect(() => {
    ;[index, index + 1, index + 2].forEach((i) => {
      const slide = slides[i]
      if (!slide || slide.type !== 'image' || loaded.has(i)) return
      const img = new Image()
      img.onload = () => setLoaded((prev) => (prev.has(i) ? prev : new Set(prev).add(i)))
      img.src = slide.image
    })
  }, [index, slides, loaded])

  // ESC closes, arrow keys navigate (desktop/keyboard support).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowLeft') prev()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, next, prev])

  // Lock background scroll while the viewer is open.
  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prevOverflow }
  }, [])

  const clearHoldTimer = () => {
    if (gesture.current.holdTimer) {
      clearTimeout(gesture.current.holdTimer)
      gesture.current.holdTimer = null
    }
  }

  const handlePointerDown = (e) => {
    if (e.target.closest('.st-no-nav')) return
    gesture.current.active = true
    gesture.current.startX = e.clientX
    gesture.current.startY = e.clientY
    gesture.current.holding = false
    gesture.current.swiping = false
    gesture.current.holdTimer = setTimeout(() => {
      gesture.current.holding = true
      pause()
    }, TAP_HOLD_MS)
  }

  const handlePointerMove = (e) => {
    if (!gesture.current.active) return
    const dx = e.clientX - gesture.current.startX
    const dy = e.clientY - gesture.current.startY

    if (!gesture.current.swiping && dy > 16 && dy > Math.abs(dx)) {
      gesture.current.swiping = true
      clearHoldTimer()
      pause()
    }
    if (gesture.current.swiping) {
      const clamped = Math.max(0, dy)
      setDragPhase('dragging')
      setDragY(clamped)
    }
  }

  const endGesture = () => {
    clearHoldTimer()
    gesture.current.active = false
    gesture.current.holding = false
    gesture.current.swiping = false
  }

  const handlePointerUp = (e) => {
    if (!gesture.current.active) return
    const wasSwiping = gesture.current.swiping
    const wasHolding = gesture.current.holding
    endGesture()

    if (wasSwiping) {
      if (dragY > SWIPE_CLOSE_PX) { onClose(); return }
      setDragPhase('snapping')
      setDragY(0)
      resume()
      window.setTimeout(() => setDragPhase('idle'), 260)
      return
    }

    if (wasHolding) {
      resume()
      return
    }

    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    if (x < rect.width * 0.35) prev()
    else next()
  }

  const handlePointerCancel = () => {
    if (!gesture.current.active) return
    const wasSwiping = gesture.current.swiping
    endGesture()
    if (wasSwiping) {
      setDragPhase('snapping')
      setDragY(0)
      window.setTimeout(() => setDragPhase('idle'), 260)
    }
    resume()
  }

  const slide = slides[index]
  const stageStyle = dragPhase === 'dragging'
    ? { transform: `translateY(${dragY}px) scale(${Math.max(1 - dragY / 2200, 0.92)})`, opacity: Math.max(1 - dragY / 420, 0.35), transition: 'none' }
    : dragPhase === 'snapping'
      ? { transform: 'translateY(0) scale(1)', opacity: 1, transition: 'transform .25s ease, opacity .25s ease' }
      : undefined

  return (
    <div className="st-viewer" role="dialog" aria-modal="true" aria-label={`${story.title} story`}>
      <div
        className="st-stage"
        style={stageStyle}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={(e) => { if (e.buttons === 1) handlePointerCancel() }}
      >
        <div className="st-slide-frame" key={index}>
          {slide.type === 'cta' ? (
            <div className="st-cta-slide">
              <div className="st-cta-glow" aria-hidden="true" />
              <span className="st-cta-eyebrow">{slide.eyebrow}</span>
              <h2 className="st-cta-heading">{slide.heading}</h2>
              <p className="st-cta-body">{slide.body}</p>
              <Link to={slide.to} className="st-cta-btn st-no-nav">
                {slide.ctaLabel} <ArrowRight size={17} />
              </Link>
            </div>
          ) : (
            <div className="st-media">
              {!loaded.has(index) && <div className="st-media-skeleton" aria-hidden="true" />}
              <img
                src={slide.image}
                alt=""
                className={`st-media-img${paused ? ' st-anim-paused' : ''}`}
                style={{ animationDuration: `${durations[index]}ms` }}
                onLoad={() => setLoaded((prev) => (prev.has(index) ? prev : new Set(prev).add(index)))}
                draggable={false}
              />
            </div>
          )}
          <div className="st-scrim" aria-hidden="true" />
        </div>

        <div className="st-top-bar st-no-nav">
          <StoryProgressBar count={slides.length} index={index} paused={paused} durations={durations} onSegmentComplete={next} />
          <div className="st-header-row">
            <div className="st-header-meta">
              <span className="st-header-title">{story.title}</span>
              <span className="st-header-sub">{story.subtitle}</span>
            </div>
            <button className="st-close-btn" onClick={onClose} aria-label="Close story"><X size={20} /></button>
          </div>
        </div>
      </div>
    </div>
  )
}
