import { Sun, CloudSun, CloudFog, CloudDrizzle, CloudRain, Snowflake, CloudLightning, Cloud, Droplets, Wind, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { cardLabel, conditionLabel } from './travelCardLabels'

const CONDITION_ICON = {
  Clear: Sun,
  'Partly Cloudy': CloudSun,
  Fog: CloudFog,
  Drizzle: CloudDrizzle,
  Rain: CloudRain,
  Snow: Snowflake,
  Thunderstorm: CloudLightning,
  Unknown: Cloud,
}

function formatDate(iso) {
  if (!iso) return ''
  try {
    return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  } catch {
    return iso
  }
}

function StatTile({ icon: Icon, label, value }) {
  return (
    <div style={{
      flex: '1 1 0', minWidth: 84, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
      padding: '10px 6px', borderRadius: 10, background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border)',
    }}>
      <Icon size={16} style={{ color: 'var(--text-secondary)' }} />
      <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>{value}</span>
      <span style={{ fontSize: 10.5, color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.2 }}>{label}</span>
    </div>
  )
}

export default function WeatherCard({ data, explanation, language = 'en' }) {
  const Icon = CONDITION_ICON[data.condition] || Cloud
  const warnings = (data.tips || []).filter(t => t.startsWith('WARNING:'))
  const tips = (data.tips || []).filter(t => !t.startsWith('WARNING:'))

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
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#F4EDE1' }}>{data.location}</div>
          <div style={{ fontSize: 11.5, color: 'rgba(244,237,225,0.75)' }}>{formatDate(data.date)}</div>
        </div>
        <Icon size={30} style={{ color: '#F4EDE1', opacity: 0.9 }} />
      </div>

      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Hero temperature */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 32, fontWeight: 800, color: 'var(--text-primary)' }}>{data.temperature}°</span>
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)' }}>{conditionLabel(data.condition, language)}</span>
        </div>

        {explanation && (
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.45 }}>{explanation}</p>
        )}

        {/* Stat tiles */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <StatTile icon={Droplets} label={cardLabel('humidity', language)} value={`${data.humidity}%`} />
          <StatTile icon={CloudRain} label={cardLabel('rain', language)} value={`${data.rain_probability}%`} />
          <StatTile icon={Wind} label={cardLabel('wind', language)} value={`${data.wind_speed_kmh} km/h`} />
        </div>

        {/* Warnings — status color, always icon + label */}
        {warnings.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {warnings.map((w, i) => (
              <div key={i} style={{
                display: 'flex', alignItems: 'flex-start', gap: 8,
                padding: '8px 10px', borderRadius: 10,
                background: 'rgba(217,68,58,0.12)', border: '1px solid rgba(217,68,58,0.35)',
              }}>
                <AlertTriangle size={15} style={{ color: '#E0524A', flexShrink: 0, marginTop: 1 }} />
                <span style={{ fontSize: 12.5, color: '#E0524A', fontWeight: 600, lineHeight: 1.35 }}>
                  {cardLabel('warning', language)}: {w.replace('WARNING: ', '')}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Regular tips */}
        {tips.length > 0 && (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {tips.map((t, i) => (
              <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                <CheckCircle2 size={14} style={{ color: 'var(--text-muted)', flexShrink: 0, marginTop: 1 }} />
                {t}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

