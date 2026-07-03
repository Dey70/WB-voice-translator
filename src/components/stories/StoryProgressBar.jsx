export default function StoryProgressBar({ count, index, paused, durations, onSegmentComplete }) {
  return (
    <div className="st-progress-row" role="presentation">
      {Array.from({ length: count }, (_, i) => (
        <div className="st-progress-track" key={i}>
          {i < index && <div className="st-progress-fill st-progress-fill--done" />}
          {i === index && (
            <div
              key={`active-${index}`}
              className={`st-progress-fill st-progress-fill--active${paused ? ' st-anim-paused' : ''}`}
              style={{ animationDuration: `${durations[i]}ms` }}
              onAnimationEnd={onSegmentComplete}
            />
          )}
        </div>
      ))}
    </div>
  )
}
