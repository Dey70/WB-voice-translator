// Shared worldwide place-name resolution used by both the weather and route
// tools. Open-Meteo's geocoder is free and keyless — no new provider signup
// needed for a one-day prototype.
const geocodeCache = new Map()

async function geocodePlace(name) {
  const key = name.trim().toLowerCase()
  if (geocodeCache.has(key)) return geocodeCache.get(key)

  const params = new URLSearchParams({ name: name.trim(), count: '1', language: 'en', format: 'json' })
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6000)
  try {
    const upstream = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, { signal: controller.signal })
    if (!upstream.ok) throw new Error(`Geocoder returned HTTP ${upstream.status}`)
    const data = await upstream.json()
    const place = data.results?.[0]
    if (!place) {
      const error = new Error(`Could not find "${name}" as a place.`)
      error.code = 'LOCATION_NOT_FOUND'
      throw error
    }
    const resolved = {
      name: place.name,
      country: place.country,
      lat: place.latitude,
      lng: place.longitude,
    }
    geocodeCache.set(key, resolved)
    return resolved
  } finally {
    clearTimeout(timeout)
  }
}

module.exports = { geocodePlace }
