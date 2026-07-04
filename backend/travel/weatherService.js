const { geocodePlace } = require('./geocode')

const MAX_FORECAST_DAYS = 15

// Minimal WMO weather-code → plain condition mapping (Open-Meteo uses WMO codes).
function conditionFromCode(code) {
  if (code === 0) return 'Clear'
  if ([1, 2, 3].includes(code)) return 'Partly Cloudy'
  if ([45, 48].includes(code)) return 'Fog'
  if ([51, 53, 55, 56, 57].includes(code)) return 'Drizzle'
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'Rain'
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Snow'
  if ([95, 96, 99].includes(code)) return 'Thunderstorm'
  return 'Unknown'
}

// Deterministic rule layer — the LLM explains these facts, it does not invent them.
function buildTravelTips({ condition, temperature, windSpeed, rainProbability }) {
  const tips = []
  if (condition === 'Rain' || condition === 'Drizzle' || rainProbability >= 50) {
    tips.push('Carry an umbrella or a light raincoat.')
    tips.push('Wear footwear suitable for wet roads.')
    tips.push('Allow extra travel time.')
  }
  if (condition === 'Thunderstorm') {
    tips.push('WARNING: Thunderstorms are expected — avoid open/exposed areas and delay travel if possible.')
  }
  if (temperature >= 35) {
    tips.push('Carry water and stay hydrated.')
    tips.push('Wear light clothing.')
    tips.push('Avoid excessive sun exposure during peak afternoon heat.')
  }
  if (temperature <= 10) {
    tips.push('Carry warm layers or a jacket.')
  }
  if (windSpeed >= 40) {
    tips.push('WARNING: Strong winds expected — secure loose items and drive carefully.')
  }
  return tips
}

async function getWeather(destination, dateISO) {
  const place = await geocodePlace(destination)

  const today = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()))
  const target = new Date(dateISO + 'T00:00:00Z')
  const daysAhead = Math.round((target - today) / 86400000)

  if (daysAhead < 0 || daysAhead > MAX_FORECAST_DAYS) {
    return { unavailable: true, location: place.name, date: dateISO }
  }

  const params = new URLSearchParams({
    latitude: String(place.lat),
    longitude: String(place.lng),
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode,windspeed_10m_max,relative_humidity_2m_mean',
    timezone: 'auto',
    start_date: dateISO,
    end_date: dateISO,
  })
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  let data
  try {
    const upstream = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal: controller.signal })
    if (!upstream.ok) throw new Error(`Weather provider returned HTTP ${upstream.status}`)
    data = await upstream.json()
  } finally {
    clearTimeout(timeout)
  }

  const daily = data.daily
  if (!daily?.time?.length) {
    return { unavailable: true, location: place.name, date: dateISO }
  }

  const code = daily.weathercode[0]
  const temperature = Math.round((daily.temperature_2m_max[0] + daily.temperature_2m_min[0]) / 2)
  const condition = conditionFromCode(code)
  const humidity = Math.round(daily.relative_humidity_2m_mean?.[0] ?? 0)
  const rainProbability = Math.round(daily.precipitation_probability_max?.[0] ?? 0)
  const windSpeed = Math.round(daily.windspeed_10m_max?.[0] ?? 0)

  const weather = {
    location: place.name,
    date: dateISO,
    temperature,
    condition,
    humidity,
    rain_probability: rainProbability,
    wind_speed_kmh: windSpeed,
  }

  return { ...weather, tips: buildTravelTips({ condition, temperature, windSpeed, rainProbability }) }
}

module.exports = { getWeather }
