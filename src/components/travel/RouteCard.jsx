import { MapPin, Milestone, Clock, Radio } from 'lucide-react'
import { cardLabel, formatDuration } from './travelCardLabels'

function StatTile({ icon: Icon, label, value }) {
  return (
    <div style={{
      flex: '1 1 0', minWidth: 100, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
      padding: '10px 6px', borderRadius: 10, background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border)',
    }}>
      <Icon size={16} style={{ color: 'var(--text-secondary)' }} />
      <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>{value}</span>
      <span style={{ fontSize: 10.5, color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.2 }}>{label}</span>
    </div>
  )
}

export default function RouteCard({ data, explanation, language = 'en' }) {
  const isLive = data.source === 'live'

  return (
    <div style={{
      border: '1px solid var(--border)', borderRadius: 16, overflow: 'hidden',
      background: 'rgba(255,255,255,0.04)', maxWidth: '92%',
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '12px 14px', background: 'linear-gradient(135deg, rgba(14,90,80,0.55), rgba(20,50,70,0.55))',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <MapPin size={16} style={{ color: '#F4EDE1', opacity: 0.9, flexShrink: 0 }} />
          <span style={{ fontSize: 14.5, fontWeight: 700, color: '#F4EDE1' }}>
            {data.origin} → {data.destination}
          </span>
        </div>
        <span style={{
          display: 'flex', alignItems: 'center', gap: 4,
          fontSize: 10.5, fontWeight: 700, color: '#F4EDE1', opacity: 0.85,
          padding: '3px 8px', borderRadius: 999, border: '1px solid rgba(244,237,225,0.35)',
        }}>
          <Radio size={10} />
          {cardLabel(isLive ? 'liveRoute' : 'estRoute', language)}
        </span>
      </div>

      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {explanation && (
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.45 }}>{explanation}</p>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <StatTile icon={Milestone} label={cardLabel('distance', language)} value={`${data.distance_km} km`} />
          <StatTile icon={Clock} label={cardLabel('duration', language)} value={formatDuration(data.duration_minutes, language)} />
        </div>
      </div>
    </div>
  )
}
