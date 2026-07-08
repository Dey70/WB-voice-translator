import { useCallback, useState } from 'react'

export function useStoryPlayer(slideCount, { onComplete } = {}) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  const next = useCallback(() => {
    setIndex((i) => {
      if (i >= slideCount - 1) {
        onComplete?.()
        return i
      }
      return i + 1
    })
  }, [slideCount, onComplete])

  const prev = useCallback(() => {
    setIndex((i) => Math.max(0, i - 1))
  }, [])

  const pause = useCallback(() => setPaused(true), [])
  const resume = useCallback(() => setPaused(false), [])

  return {
    index,
    isFirst: index === 0,
    isLast: index === slideCount - 1,
    paused,
    next,
    prev,
    pause,
    resume,
  }
}
